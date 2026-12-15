import { describe, expect, it, vi } from 'vitest';
import { Booking, BookingStatus } from '../domain/booking.aggregate.js';
import { BookingMatch, MatchPropose } from '../domain/entity/booking.match.entity.js';
import { BookingTeam } from '../domain/entity/booking.team.entity.js';
import { AwardBookingPromotionsService } from '../../promotions/application/award-booking-promotions.service.js';
import { RecordBookingMatchResultService } from '../../player/application/record-booking-match-result.service.js';
import { Match, MatchStatus } from '../../match/domain/match.aggregate.js';
import type { BookingMatchTransaction, IBookingMatchUnitOfWork } from './booking-match.unit-of-work.js';
import { SaveBookingMatchService } from './save-booking-match.service.js';

const start = new Date('2026-01-01T10:00:00Z');
const sets = [{ setNumber: 1, team1Games: 6, team2Games: 4 }];

function booking(status?: MatchPropose, seconds = 0): Booking {
  const updatedAt = new Date(start.getTime() + seconds * 1000);
  return Booking.reconstitute({
    id: 'booking-1', clubId: 'club-1', courtId: 'court-1', createdById: 'user-1',
    createdByStaff: false, startsAt: start, endsAt: new Date('2026-01-01T11:00:00Z'),
    price: 10, status: status === MatchPropose.ACCEPTED ? BookingStatus.END : BookingStatus.IN_PROGRESS,
    teams: [1, 2].map(n => BookingTeam.create({
      bookingId: 'booking-1', teamNumber: n, teamName: `Team ${n}`,
    }, n === 1 ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000002')),
    logs: [], match: status ? BookingMatch.create({ status, proposeNumber: 1, createdAt: start }, 'match-1') : null,
    cancBy: null, cancAt: null, cancPostConfirm: null, cancReason: null, courtSize: 4,
    createdAt: start, updatedAt,
  });
}

function setup() {
  let saved: Match | null = null;
  const playerResults = new RecordBookingMatchResultService();
  const promotions = new AwardBookingPromotionsService();
  const record = vi.spyOn(playerResults, 'execute').mockResolvedValue();
  const award = vi.spyOn(promotions, 'execute').mockResolvedValue();
  const saveMetadata = vi.fn().mockResolvedValue({ id: 'match-1' });
  const transaction: BookingMatchTransaction = {
    findSportMatch: async () => saved,
    createSportMatch: async match => { saved = match; },
    saveSportMatch: async (match, expected) => {
      if (!saved || saved.updatedAt.getTime() !== expected.getTime()) throw new Error('conflict');
      saved = match;
    },
    saveMatch: saveMetadata,
    playerResults: { findByIds: vi.fn(), saveMatchResult: vi.fn() },
    promotionAwards: { getOrCreateAccount: vi.fn(), saveCredit: vi.fn() },
  };
  const unitOfWork: IBookingMatchUnitOfWork = {
    execute: async work => {
      const before = saved;
      try { return await work(transaction); } catch (error) { saved = before; throw error; }
    },
  };
  return { service: new SaveBookingMatchService(unitOfWork, promotions, playerResults),
    current: () => saved, record, award, saveMetadata, transaction };
}

describe('Booking Match unit of work', () => {
  it('stores a provisional score in Match and finalizes it on acceptance', async () => {
    const { service, current, record, award } = setup();
    await service.execute(booking(), booking(MatchPropose.PENDING, 1), sets);
    expect(current()?.status).toBe(MatchStatus.IN_PROGRESS);
    expect(current()?.score?.value).toEqual(sets);
    expect(current()?.winnerSideNumber).toBeNull();
    expect(record).not.toHaveBeenCalled();
    await service.execute(booking(MatchPropose.PENDING, 1), booking(MatchPropose.ACCEPTED, 2));
    expect(current()?.status).toBe(MatchStatus.COMPLETED);
    expect(current()?.winnerSideNumber).toBe(1);
    expect(record).toHaveBeenCalledWith(expect.any(Booking), current(), expect.anything());
    expect(award).toHaveBeenCalledOnce();
  });

  it.each([MatchPropose.DECLINED, MatchPropose.REMOVED])(
    'clears a %s proposal and reuses the same Match for the next proposal', async status => {
      const { service, current } = setup();
      await service.execute(booking(), booking(MatchPropose.PENDING, 1), sets);
      await service.execute(booking(MatchPropose.PENDING, 1), booking(status, 2));
      expect(current()?.score).toBeNull();
      expect(current()?.status).toBe(MatchStatus.IN_PROGRESS);
      await service.execute(booking(status, 2), booking(MatchPropose.PENDING, 3), sets);
      expect(current()?.id).toBe('match-1');
      expect(current()?.score?.value).toEqual(sets);
    },
  );

  it('completes directly accepted proposals and applies effects', async () => {
    const { service, current, record, award } = setup();
    await service.execute(booking(), booking(MatchPropose.ACCEPTED, 1), sets);
    expect(current()?.status).toBe(MatchStatus.COMPLETED);
    expect(record).toHaveBeenCalledOnce();
    expect(award).toHaveBeenCalledOnce();
  });

  it('rolls back Match if metadata or completion effects fail', async () => {
    const { service, current, record, saveMetadata } = setup();
    saveMetadata.mockRejectedValueOnce(new Error('conflict'));
    await expect(service.execute(booking(), booking(MatchPropose.PENDING, 1), sets)).rejects.toThrow('conflict');
    expect(current()).toBeNull();
    record.mockRejectedValueOnce(new Error('player update failed'));
    await expect(service.execute(booking(), booking(MatchPropose.ACCEPTED, 1), sets)).rejects.toThrow('player update failed');
    expect(current()).toBeNull();
  });

  it('rejects a tied result and does not persist it', async () => {
    const { service, current } = setup();
    await expect(service.execute(booking(), booking(MatchPropose.PENDING, 1), [
      ...sets, { setNumber: 2, team1Games: 4, team2Games: 6 },
    ])).rejects.toThrow('non determina un vincitore');
    expect(current()).toBeNull();
  });

  it('rejects replacement of a side even on the first proposal', async () => {
    const { service, current } = setup();
    const previous = booking();
    const updated = booking(MatchPropose.PENDING, 1);
    const replacement = BookingTeam.create({ bookingId: previous.id, teamNumber: 1, teamName: 'Replacement' });
    const altered = Booking.reconstitute({
      ...updated.toPrimitives(), teams: [replacement, updated.teams[1]], logs: updated.logs, match: updated.match,
    });
    await expect(service.execute(previous, altered, sets)).rejects.toThrow('squadre');
    expect(current()).toBeNull();
  });
});
