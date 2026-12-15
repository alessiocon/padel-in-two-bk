import { describe, expect, it, vi } from 'vitest';
import { RecordBookingMatchResultService } from '../../player/application/record-booking-match-result.service.js';
import { Booking, BookingStatus } from './booking.aggregate.js';
import { BookingPlayerStatus } from './entity/booking.player.entity.js';
import { BookingTeam } from './entity/booking.team.entity.js';
import { BookingMatchScore } from './valueObject/booking.score.value.js';
import { Match } from '../../match/domain/match.aggregate.js';
import { MatchRules } from '../../match/domain/valueObject/match.rules.value.js';
import { BookingMatch, MatchPropose } from './entity/booking.match.entity.js';

const start = new Date('2026-01-01T10:00:00Z');
const afterEnd = new Date('2026-01-01T12:00:00Z');

function createBooking(teams: BookingTeam[], status = BookingStatus.RESERVED, createdByStaff = true): Booking {
  return Booking.reconstitute({
    id: 'booking-1',
    clubId: 'club-1',
    courtId: 'court-1',
    createdById: 'staff-1',
    createdByStaff,
    startsAt: start,
    endsAt: new Date('2026-01-01T11:00:00Z'),
    price: 10,
    status,
    teams,
    logs: [],
    match: null,
    cancBy: null,
    cancAt: null,
    cancPostConfirm: null,
    cancReason: null,
    courtSize: 4,
    createdAt: start,
    updatedAt: start,
  });
}

function readyTeams(): BookingTeam[] {
  return [1, 2].map(number =>
    BookingTeam.create({
      bookingId: 'booking-1',
      teamNumber: number,
      teamName: `Team ${number}`,
    }, number === 1 ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000002')
      .addPlayer({ type: 'GUEST', firstName: 'First', lastName: 'Guest' }, BookingPlayerStatus.ACCEPTED)
      .addPlayer({ type: 'GUEST', firstName: 'Second', lastName: 'Guest' }, BookingPlayerStatus.ACCEPTED),
  );
}

describe('Staff reserved booking', () => {
  it('can exist without participants or a match and cannot start without ready players', () => {
    const booking = createBooking([]).initializeTeams([], undefined, 'Staff', true, start);

    expect(booking.status).toBe(BookingStatus.RESERVED);
    expect(booking.teams).toHaveLength(2);
    expect(booking.teams.flatMap(team => team.players)).toHaveLength(0);
    expect(booking.match).toBeNull();
    expect(booking.promotionsToAward()).toEqual([]);
    expect(() => booking.startPrenotation('staff-1', 'Staff', afterEnd))
      .toThrow('non ci sono abbastanza giocatori');
    expect(booking.status).toBe(BookingStatus.RESERVED);
  });

  it('allows staff to start an optional match and record a result after the booking ends', async () => {
    const booking = createBooking(readyTeams());
    const started = booking.startPrenotation('staff-1', 'Staff', start);

    expect(started.status).toBe(BookingStatus.IN_PROGRESS);
    expect(started.match).toBeNull();
    const sets = [{ setNumber: 1, team1Games: 6, team2Games: 4 }];
    const completed = started.AddMatchPropose({
      isStaff: true,
      username: 'Staff',
      userId: 'staff-1',
      playerId: null,
      score: BookingMatchScore.create(sets),
      time: afterEnd,
    });

    expect(started.status).toBe(BookingStatus.IN_PROGRESS);
    expect(started.match).toBeNull();
    expect(completed.status).toBe(BookingStatus.END);
    expect(completed.match?.toPrimitives()).not.toHaveProperty('score');
    expect(completed.matchTeams().map(team => team.teamNumber)).toEqual([1, 2]);
    expect(completed.logs[0].message).toContain('Set 1: 6 - 4');
    expect(completed.promotionsToAward()).toEqual([]);
    const repository = { findByIds: vi.fn(), saveMatchResult: vi.fn() };
    const match = Match.create({ id: completed.match!.id,
      rules: MatchRules.flexible(), createdAt: start }).start(start).recordResult(sets, afterEnd);
    await new RecordBookingMatchResultService().execute(completed, match, repository);
    expect(repository.findByIds).not.toHaveBeenCalled();
    expect(repository.saveMatchResult).not.toHaveBeenCalled();
  });

  it('preserves the confirmation requirement for other bookings', () => {
    expect(() => createBooking(readyTeams(), BookingStatus.PENDING, false)
      .startPrenotation('staff-1', 'Staff', start)).toThrow('confermata');
    expect(() => createBooking(readyTeams(), BookingStatus.RESERVED, false)
      .startPrenotation('staff-1', 'Staff', start)).toThrow('confermata');
    expect(createBooking(readyTeams(), BookingStatus.CONFIRMED, false)
      .startPrenotation('staff-1', 'Staff', start).status).toBe(BookingStatus.IN_PROGRESS);
  });

  it.each(['decline', 'remove'])('keeps the identity for a new proposal after %s', operation => {
    const teams = [0, 1].map(index => {
      const empty = BookingTeam.create({ bookingId: 'booking-1', teamNumber: index + 1, teamName: `Team ${index + 1}` },
        index === 0 ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000002');
      return empty.addPlayer({ type: 'REGISTERED', playerId: `player-${index + 1}` }, BookingPlayerStatus.ACCEPTED)
        .addPlayer({ type: 'GUEST', firstName: 'First', lastName: 'Guest' }, BookingPlayerStatus.ACCEPTED);
    });
    const started = createBooking(teams, BookingStatus.IN_PROGRESS);
    const proposal = { isStaff: false, username: 'Player', userId: 'user-1', playerId: 'player-1',
      score: BookingMatchScore.create([{ setNumber: 1, team1Games: 6, team2Games: 4 }]), time: afterEnd };
    const pending = started.AddMatchPropose(proposal);
    expect(pending.match?.status).toBe(MatchPropose.PENDING);
    const cleared = operation === 'decline'
      ? pending.AcceptMatchPropose({ ...proposal, playerId: 'player-2', isAccepted: false })
      : pending.removeMatchPropose(proposal);
    const next = cleared.AddMatchPropose(proposal);
    expect(next.match?.id).toBe(pending.match?.id);
    expect(next.match?.status).toBe(MatchPropose.PENDING);
    expect(next.match?.proposeNumber).toBe(2);
    expect(next.matchTeams().map(team => team.id)).toEqual(pending.matchTeams().map(team => team.id));
  });

  it('rejects teams from different bookings or with duplicate numbers at start', () => {
    const [first, second] = readyTeams();
    const wrongBooking = BookingTeam.reconstitute({ ...second.toPrimitives(), bookingId: 'other', players: second.players });
    const duplicateNumber = BookingTeam.reconstitute({ ...second.toPrimitives(), teamNumber: 1, players: second.players });
    expect(() => createBooking([first, wrongBooking]).startPrenotation('staff-1', 'Staff', start)).toThrow('squadre');
    expect(() => createBooking([first, duplicateNumber]).startPrenotation('staff-1', 'Staff', start)).toThrow('squadre');
  });

  it('protects sides and players after the booking starts', () => {
    const started = createBooking(readyTeams()).startPrenotation('staff-1', 'Staff', start);
    expect(() => started.addTeam(readyTeams()[0], afterEnd)).toThrow('già iniziato');
    expect(() => started.initializeTeams([], undefined, 'Staff', true, afterEnd)).toThrow('già iniziato');
    expect(() => started.withdrawPublicJoinRequest({ playerId: 'p', userId: 'u', username: 'P', time: afterEnd }))
      .toThrow('già iniziato');
    expect(() => started.removePlayerFromTeam(started.teams[0].id, 'p', 'P', 'staff-1', 'Staff', afterEnd))
      .toThrow('già iniziato');
  });

  it('rejects invalid numbers and extraneous proposing teams', () => {
    expect(() => BookingTeam.create({ bookingId: 'booking-1', teamNumber: 3, teamName: 'C' })).toThrow('1 or 2');
    const started = createBooking(readyTeams(), BookingStatus.IN_PROGRESS);
    const invalid = Booking.reconstitute({
      ...started.toPrimitives(), teams: started.teams, logs: started.logs,
      match: BookingMatch.create({ status: MatchPropose.PENDING, proposeNumber: 1, createdAt: start, proposeByTeamId: 'other' }),
    });
    expect(() => invalid.matchTeams()).toThrow('squadre');
  });
});
