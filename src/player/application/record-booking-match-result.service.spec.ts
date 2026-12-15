import { describe, expect, it, vi } from 'vitest';
import { Booking, BookingStatus } from '../../bookings/domain/booking.aggregate.js';
import { BookingMatch, MatchPropose } from '../../bookings/domain/entity/booking.match.entity.js';
import { BookingPlayerStatus } from '../../bookings/domain/entity/booking.player.entity.js';
import { BookingTeam } from '../../bookings/domain/entity/booking.team.entity.js';
import { Match } from '../../match/domain/match.aggregate.js';
import { MatchRules } from '../../match/domain/valueObject/match.rules.value.js';
import { Player } from '../domain/player.aggregate.js';
import { RecordBookingMatchResultService } from './record-booking-match-result.service.js';

const time = new Date('2026-01-01T10:00:00Z');
const teams = [
  BookingTeam.create({ bookingId: 'booking', teamNumber: 1, teamName: 'A' },
    '00000000-0000-4000-8000-000000000001')
    .addPlayer({ type: 'REGISTERED', playerId: '10000000-0000-4000-8000-000000000001' }, BookingPlayerStatus.ACCEPTED),
  BookingTeam.create({ bookingId: 'booking', teamNumber: 2, teamName: 'B' },
    '00000000-0000-4000-8000-000000000002')
    .addPlayer({ type: 'REGISTERED', playerId: '10000000-0000-4000-8000-000000000002' }, BookingPlayerStatus.ACCEPTED),
];
const booking = Booking.reconstitute({
  id: 'booking', clubId: 'club', courtId: 'court', createdById: 'user', createdByStaff: false,
  startsAt: time, endsAt: new Date('2026-01-01T11:00:00Z'), price: 10, status: BookingStatus.END,
  teams, logs: [], match: BookingMatch.create({ status: MatchPropose.ACCEPTED, proposeNumber: 1, createdAt: time }, 'match'),
  cancBy: null, cancAt: null, cancPostConfirm: null, cancReason: null, courtSize: 4, createdAt: time, updatedAt: time,
});
const inProgress = Match.create({ id: 'match',
  rules: MatchRules.flexible(), createdAt: time }).start(time);

describe('RecordBookingMatchResultService', () => {
  it('uses the completed Match score for both players and their history', async () => {
    const match = inProgress.recordResult([
      { setNumber: 1, team1Games: 6, team2Games: 4 },
      { setNumber: 2, team1Games: 3, team2Games: 6 },
      { setNumber: 3, team1Games: 6, team2Games: 2 },
    ], time);
    const players = [
      Player.create('user-1', time, '10000000-0000-4000-8000-000000000001'),
      Player.create('user-2', time, '10000000-0000-4000-8000-000000000002'),
    ];
    const repository = { findByIds: vi.fn().mockResolvedValue(players), saveMatchResult: vi.fn() };
    await new RecordBookingMatchResultService().execute(booking, match, repository);
    expect(repository.saveMatchResult).toHaveBeenCalledTimes(2);
    const first = repository.saveMatchResult.mock.calls[0][1] as Player;
    const second = repository.saveMatchResult.mock.calls[1][1] as Player;
    expect([first.wins, first.setsWon, first.setsLost, first.gamesWon, first.gamesLost]).toEqual([1, 2, 1, 15, 12]);
    expect([second.losses, second.setsWon, second.setsLost, second.gamesWon, second.gamesLost]).toEqual([1, 1, 2, 12, 15]);
    expect(first.levelHistory[0].bookingMatchId).toBe(match.id);
  });

  it('rejects a provisional match before applying effects', async () => {
    const repository = { findByIds: vi.fn(), saveMatchResult: vi.fn() };
    await expect(new RecordBookingMatchResultService().execute(booking, inProgress, repository)).rejects.toThrow();
    expect(repository.findByIds).not.toHaveBeenCalled();
  });

  it('attributes a side 2 victory to the second booking team', async () => {
    const match = inProgress.recordResult([{ setNumber: 1, team1Games: 3, team2Games: 6 }], time);
    const players = [
      Player.create('user-1', time, '10000000-0000-4000-8000-000000000001'),
      Player.create('user-2', time, '10000000-0000-4000-8000-000000000002'),
    ];
    const repository = { findByIds: vi.fn().mockResolvedValue(players), saveMatchResult: vi.fn() };
    await new RecordBookingMatchResultService().execute(booking, match, repository);
    expect((repository.saveMatchResult.mock.calls[0][1] as Player).losses).toBe(1);
    expect((repository.saveMatchResult.mock.calls[1][1] as Player).wins).toBe(1);
  });

  it('rejects mismatched booking-side mappings before applying results', async () => {
    const match = inProgress.recordResult([{ setNumber: 1, team1Games: 6, team2Games: 3 }], time);
    const wrongBooking = Booking.reconstitute({
      ...booking.toPrimitives(), teams: [teams[0], teams[0]], logs: booking.logs, match: booking.match,
    });
    const repository = { findByIds: vi.fn(), saveMatchResult: vi.fn() };
    await expect(new RecordBookingMatchResultService().execute(wrongBooking, match, repository)).rejects.toThrow('squadre');
    expect(repository.findByIds).not.toHaveBeenCalled();
  });
});
