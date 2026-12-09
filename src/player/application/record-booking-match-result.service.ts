import { BadRequestException, Injectable } from '@nestjs/common';
import type { Booking } from '../../bookings/domain/booking.aggregate.js';
import { BookingPlayerStatus } from '../../bookings/domain/entity/booking.player.entity.js';
import { MatchPropose } from '../../bookings/domain/entity/booking.match.entity.js';
import type { IPlayerRepository } from '../infrastructure/player-IRepository.js';

@Injectable()
export class RecordBookingMatchResultService {
  async execute(booking: Booking, repository: Pick<IPlayerRepository, 'findByIds' | 'saveMatchResult'>): Promise<void> {
    const match = booking.match;
    if (!match || match.status !== MatchPropose.ACCEPTED) {
      throw new BadRequestException('Il risultato della partita non è stato accettato.');
    }

    const teamOne = booking.teams.find(team => team.teamNumber === 1);
    const teamTwo = booking.teams.find(team => team.teamNumber === 2);
    if (booking.teams.length !== 2 || !teamOne || !teamTwo || ![1, 2].includes(match.winnerTeamNumber)) {
      throw new BadRequestException('Squadre o risultato della partita non validi.');
    }

    const registeredPlayers = [teamOne, teamTwo].map(team => team.players
      .filter(player => player.status === BookingPlayerStatus.ACCEPTED && player.playerId !== null)
      .map(player => player.playerId!));
    const playerIds = registeredPlayers.flat();
    if (new Set(playerIds).size !== playerIds.length) {
      throw new BadRequestException('Un giocatore non può partecipare più volte alla partita.');
    }
    if (playerIds.length === 0) return;

    const players = await repository.findByIds(playerIds);
    if (players.length !== playerIds.length) throw new BadRequestException('Uno o alcuni giocatori non sono stati trovati.');
    const playersById = new Map(players.map(player => [player.id, player]));
    const teamLevels = registeredPlayers.map(teamPlayers => teamPlayers.length === 0
      ? null
      : teamPlayers.reduce((sum, playerId) => sum + playersById.get(playerId)!.level, 0) / teamPlayers.length);
    const completedAt = new Date(Math.max(booking.updatedAt.getTime(), ...players.map(player => player.updatedAt.getTime() + 1)));

    for (const playerId of [...playerIds].sort()) {
      const teamIndex = registeredPlayers[0].includes(playerId) ? 0 : 1;
      const teamNumber = teamIndex + 1;
      const player = playersById.get(playerId)!;
      const teamGames = (set: (typeof match.score.value)[number]) => teamNumber === 1 ? set.team1Games : set.team2Games;
      const opponentGames = (set: (typeof match.score.value)[number]) => teamNumber === 1 ? set.team2Games : set.team1Games;
      const setsWon = match.score.value.filter(set => teamGames(set) > opponentGames(set)).length;
      const setsLost = match.score.value.filter(set => teamGames(set) < opponentGames(set)).length;
      const gamesWon = match.score.value.reduce((total, set) => total + teamGames(set), 0);
      const gamesLost = match.score.value.reduce((total, set) => total + opponentGames(set), 0);
      const updated = player.recordMatchResult({
        bookingMatchId: match.id,
        won: match.winnerTeamNumber === teamNumber,
        setsWon,
        setsLost,
        gamesWon,
        gamesLost,
        teamLevel: teamLevels[teamIndex]!,
        opponentLevel: teamLevels[1 - teamIndex],
        completedAt,
      });
      await repository.saveMatchResult(player, updated);
    }
  }
}