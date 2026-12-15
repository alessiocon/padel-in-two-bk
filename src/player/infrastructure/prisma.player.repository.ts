import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '@prisma/client';
import  type { IPlayerRepository } from './player-IRepository.js';
import { Player } from '../domain/player.aggregate.js';
import { playerCheckSelect, PlayerMapper, PrismaPlayerCheckSelect } from './prisma.player.mapper.js';
import type { PlayerDetailResDto, PlayerQuickResDto } from '../presentation/player.dto.js';

@Injectable()
export class PrismaPlayerRepository implements IPlayerRepository {
  constructor(private readonly prisma: PrismaService) {}

  forMatchResults(transaction: Prisma.TransactionClient): Pick<IPlayerRepository, 'findByIds' | 'saveMatchResult'> {
    return {
      findByIds: playerIds => this.findByIds(playerIds, transaction),
      saveMatchResult: (previous, updated) => this.saveMatchResult(previous, updated, transaction),
    };
  }

  async findByIds(playerIds: readonly string[], transaction?: Prisma.TransactionClient): Promise<Player[]> {
    const records = await (transaction ?? this.prisma).player.findMany({
      where: { id: { in: [...playerIds] } },
      include: { levelHistory: true },
    });
    return records.map(record => PlayerMapper.prismaPlayerToDomain(record));
  }

  async saveMatchResult(previous: Player, updated: Player, transaction?: Prisma.TransactionClient): Promise<void> {
    const history = updated.levelHistory.at(-1);
    if (!history || history.playerId !== previous.id || !history.bookingMatchId) {
      throw new BadRequestException('Storico della partita non valido.');
    }
    const save = async (client: Prisma.TransactionClient) => {
      const previousUpdatedAt = previous.updatedAt;
      const changed = await client.player.updateMany({
        where: {
          id: previous.id,
          updatedAt: { gte: previousUpdatedAt, lt: new Date(previousUpdatedAt.getTime() + 1) },
          level: previous.level,
          matchesPlayed: previous.matchesPlayed,
          wins: previous.wins,
          losses: previous.losses,
          setsWon: previous.setsWon,
          setsLost: previous.setsLost,
          gamesWon: previous.gamesWon,
          gamesLost: previous.gamesLost,
          reliabilityScore: previous.reliabilityScore,
        },
        data: {
          level: updated.level,
          matchesPlayed: updated.matchesPlayed,
          wins: updated.wins,
          losses: updated.losses,
          setsWon: updated.setsWon,
          setsLost: updated.setsLost,
          gamesWon: updated.gamesWon,
          gamesLost: updated.gamesLost,
          updatedAt: updated.updatedAt,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Il livello di un giocatore è cambiato contemporaneamente. Riprova.');
      }
      await client.playerLevelHistory.create({ data: history.toPrimitives() });
    };
    if (transaction) {
      await save(transaction);
    } else {
      await this.prisma.$transaction(save);
    }
  }

  async create(player: Player): Promise<Player> {
    const playerPrimitive = PlayerMapper.domainPlayerToPrisma(player);
    
    try {
        const record = await this.prisma.player.create({
          data: playerPrimitive,
          include: {levelHistory: true}
        });
        
        return PlayerMapper.prismaPlayerToDomain(record);
      } catch (error) {
        throw new BadRequestException("non è stato possibile creare il player")
      }
  }


  async findById(id: string): Promise<Player> {

    const record = await this.prisma.player.findFirst({
      where: {id},
      include: {
        levelHistory: true
      }
    });

    if(record === null) throw new BadRequestException("Player non trovato")

    return PlayerMapper.prismaPlayerToDomain(record);
  }

  async findByUserId(userId: string): Promise<PrismaPlayerCheckSelect> {

    const record = await this.prisma.player.findFirst({
      where: {userId},
      select: playerCheckSelect
    });

    if(record === null) throw new BadRequestException("Player non trovato")

    return {id: record.id};
  }


  async findAll(ids?: string[]): Promise<Player[]> {
    const whereCondition: Prisma.PlayerWhereInput = {};
    if (ids && ids.length > 0) {
      whereCondition.id = {
        in: ids
      };
    }

    const records = await this.prisma.player.findMany({
      where: whereCondition,
      include: {
        levelHistory: true
      }
    });

    return records.map((record) => PlayerMapper.prismaPlayerToDomain(record));
  }

  async checkIfExist(ids: string[]): Promise<string[]> {
    const whereCondition: Prisma.PlayerWhereInput = {};
    if (ids && ids.length > 0) {
      whereCondition.id = {
        in: ids
      };
    }

    const records = await this.prisma.player.findMany({
      where: whereCondition,
      select: {
        id: true
      }
    });

    return records.map(x => x.id);
  }

  async RO_FindQuickById(id: string): Promise<PlayerQuickResDto> {
    const player = await this.prisma.player.findUnique({
      where: { id },
      select: {
        id: true,
        level: true,
        matchesPlayed: true,
        wins: true,
        losses: true,
        reliabilityScore: true,
      },
    });
    if (!player) throw new NotFoundException('Player non trovato');
    return { ...player, level: player.level.toNumber(), reliabilityScore: player.reliabilityScore.toNumber() };
  }

  async RO_FindDetailsById(id: string): Promise<PlayerDetailResDto> {
    const now = new Date();
    const from = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const player = await this.prisma.player.findUnique({
      where: { id },
      select: {
        id: true,
        level: true,
        matchesPlayed: true,
        wins: true,
        losses: true,
        setsWon: true,
        setsLost: true,
        gamesWon: true,
        gamesLost: true,
        reliabilityScore: true,
        levelHistory: {
          where: { createdAt: { gte: from, lte: now } },
          orderBy: { createdAt: 'asc' },
          select: { levelAfter: true, createdAt: true },
        },
        bookingPlayers: {
          where: {
            status: 'ACCEPTED',
            team: {
              booking: {
                status: 'END',
                startsAt: { gte: from, lte: now },
                match: { is: { status: 'ACCEPTED' } },
              },
            },
          },
          select: {
            team: {
              select: {
                teamNumber: true,
                booking: {
                  select: {
                    startsAt: true,
                    match: {
                      select: {
                        id: true,
                        match: { select: { status: true, winnerSideNumber: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!player) throw new NotFoundException('Player non trovato');

    const seenMatches = new Set<string>();
    const bookings = player.bookingPlayers.flatMap(participant => {
      const { booking, teamNumber } = participant.team;
      const match = booking.match;
      if (!match || match.match.status !== 'COMPLETED' || seenMatches.has(match.id)) return [];
      if ((match.match.winnerSideNumber !== 1 && match.match.winnerSideNumber !== 2) ||
          (teamNumber !== 1 && teamNumber !== 2)) {
        throw new Error(`Squadre o vincitore del match ${match.id} non validi.`);
      }
      seenMatches.add(match.id);

      return [{
        startsAt: booking.startsAt.toISOString(),
        won: teamNumber === match.match.winnerSideNumber,
      }];
    });
    bookings.sort((first, second) => second.startsAt.localeCompare(first.startsAt));

    return {
      id: player.id,
      level: player.level.toNumber(),
      matchesPlayed: player.matchesPlayed,
      wins: player.wins,
      losses: player.losses,
      reliabilityScore: player.reliabilityScore.toNumber(),
      setsWon: player.setsWon,
      setsLost: player.setsLost,
      gamesWon: player.gamesWon,
      gamesLost: player.gamesLost,
      bookings,
      levelHistory: player.levelHistory.map(history => ({
        level: history.levelAfter.toString(),
        date: history.createdAt.toISOString(),
      })),
    };
  }

}
