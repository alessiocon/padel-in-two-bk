import { MatchPropose as PrismaMatchPropose, MatchStatus, BookingStatus as PrismaBookingStatus, Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../database/prisma.service.js';
import { Booking, BookingStatus } from '../domain/booking.aggregate.js';
import { BookingMatch, MatchPropose } from '../domain/entity/booking.match.entity.js';
import { BookingMapper, type PrismaCalendarBookingSelect, type PrismaMatchDetailsSelect } from './prisma-booking-mapper.js';
import { PrismaBookingRepository } from './prisma-booking-repository.js';

const now = new Date('2026-01-01T10:00:00Z');
const sets = [
  { setNumber: 1, team1Games: 6, team2Games: 2 },
  { setNumber: 2, team1Games: 6, team2Games: 2 },
  { setNumber: 3, team1Games: 6, team2Games: 2 },
  { setNumber: 4, team1Games: 2, team2Games: 6 },
  { setNumber: 5, team1Games: 2, team2Games: 6 },
];

describe('Booking match persistence without format', () => {
  it('uses the mapped winning side in the calendar', () => {
    const record: PrismaCalendarBookingSelect = {
      id: 'booking-1', clubId: 'club-1', status: PrismaBookingStatus.END, startsAt: now, endsAt: now,
      price: new Prisma.Decimal(10), club: { name: 'Club' }, court: { isIndoor: false },
      teams: [
        { id: 'team-2', teamNumber: 2, teamName: 'B', players: [{ playerId: 'player-2' }] },
        { id: 'team-1', teamNumber: 1, teamName: 'A', players: [{ playerId: 'player-1' }] },
      ],
      match: { status: PrismaMatchPropose.ACCEPTED,
        match: { status: MatchStatus.COMPLETED, winnerSideNumber: 2, sets: [{ team1Games: 3, team2Games: 6 }] } },
    };
    expect(BookingMapper.prismaToCalendarBookingResDto(record, 'player-2'))
      .toMatchObject({ win: true, team1: 'A', team2: 'B', setTeam1: 0, setTeam2: 1 });
    expect(BookingMapper.prismaToCalendarBookingResDto(record, 'player-1').win).toBe(false);
  });

  it('maps a stored result to a response without a format', () => {
    const record: PrismaMatchDetailsSelect = {
      id: 'match-1',
      bookingId: 'booking-1',
      status: PrismaMatchPropose.ACCEPTED,
      proposeByTeamId: null,
      proposeNumber: 1,
      booking: { teams: [
        { id: 'team-1', teamName: 'A', teamNumber: 1, players: [] },
        { id: 'team-2', teamName: 'B', teamNumber: 2, players: [] },
      ] },
      match: {
        id: 'match-1', status: MatchStatus.COMPLETED,
        setsToWin: null, winByTwoSets: false, maxSetsPerSide: 9, winnerSideNumber: 1,
        cancellationReason: null, createdAt: now, updatedAt: now,
        sets: sets.map(set => ({ ...set, id: `set-${set.setNumber}`, matchId: 'match-1' })),
      },
    };

    const response = BookingMapper.prismaToMatchDto(record);

    expect(response).not.toHaveProperty('format');
    expect(response.winnerTeamNumber).toBe(1);
    expect(response.sets).toHaveLength(5);
    expect(response.team1Name).toBe('A');
    expect(response.team2Name).toBe('B');
    expect(response).not.toHaveProperty('side1TeamId');

    const pending = BookingMapper.prismaToMatchDto({
      ...record, status: PrismaMatchPropose.PENDING,
      match: { ...record.match, status: MatchStatus.IN_PROGRESS, winnerSideNumber: null },
    });
    expect(pending.winnerTeamNumber).toBeNull();
    expect(pending.sets).toHaveLength(5);

    const declined = BookingMapper.prismaToMatchDto({
      ...record, status: PrismaMatchPropose.DECLINED,
      match: { ...record.match, status: MatchStatus.IN_PROGRESS, winnerSideNumber: null, sets: [] },
    });
    expect(declined.winnerTeamNumber).toBeNull();
    expect(declined.sets).toEqual([]);
    expect(() => BookingMapper.prismaToMatchDto({ ...record, status: PrismaMatchPropose.PENDING }))
      .toThrow('Stato della proposta incoerente');
    expect(() => BookingMapper.prismaToMatchDto({ ...record, booking: { teams: [record.booking.teams[0]] } }))
      .toThrow('Squadre del booking match');
    expect(() => BookingMapper.prismaToMatchDto({ ...record, proposeByTeamId: 'other' }))
      .toThrow('Squadre del booking match');
  });

  it('builds a match upsert without persisting a format', async () => {
    const module = await Test.createTestingModule({
      providers: [PrismaBookingRepository, { provide: PrismaService, useValue: {} }],
    }).compile();
    const repository = module.get(PrismaBookingRepository);
    const match = BookingMatch.create({
      status: MatchPropose.ACCEPTED,
      proposeNumber: 1,
      createdAt: now,
    }, 'match-1');
    const booking = Booking.reconstitute({
      id: 'booking-1',
      clubId: 'club-1',
      courtId: 'court-1',
      createdById: 'user-1',
      createdByStaff: false,
      startsAt: now,
      endsAt: new Date('2026-01-01T11:00:00Z'),
      price: 10,
      status: BookingStatus.END,
      teams: [],
      logs: [],
      match,
      cancBy: null,
      cancAt: null,
      cancPostConfirm: null,
      cancReason: null,
      courtSize: 4,
      createdAt: now,
      updatedAt: now,
    });

    const upsert = repository.buildMatchUpsert(booking);

    expect(upsert?.matchCreateData).not.toHaveProperty('format');
    expect(upsert?.matchUpdateData).not.toHaveProperty('format');
    expect(upsert?.matchCreateData).not.toHaveProperty('winnerTeamNumber');
    expect(upsert?.matchCreateData).not.toHaveProperty('sets');
    expect(upsert?.matchCreateData.id).toBe('match-1');
    expect(upsert?.matchCreateData).not.toHaveProperty('side1TeamId');
    expect(upsert?.matchCreateData).not.toHaveProperty('side2TeamId');
    expect(upsert?.matchUpdateData).not.toHaveProperty('side1TeamId');
    expect(upsert?.matchUpdateData).not.toHaveProperty('side2TeamId');
    expect(upsert?.matchUpdateData.proposeNumber).toBe(1);
  });

  it('detects stale booking versions before writing proposal metadata', async () => {
    const changed = vi.fn().mockResolvedValue({ count: 0 });
    const save = vi.fn();
    const transaction = { booking: { updateMany: changed }, bookingMatch: { upsert: save } };
    const module = await Test.createTestingModule({
      providers: [PrismaBookingRepository, {
        provide: PrismaService, useValue: { $transaction: (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction) },
      }],
    }).compile();
    const booking = Booking.reconstitute({
      id: 'booking-1', clubId: 'club-1', courtId: 'court-1', createdById: 'user-1', createdByStaff: false,
      startsAt: now, endsAt: new Date('2026-01-01T11:00:00Z'), price: 10, status: BookingStatus.IN_PROGRESS,
      teams: [], logs: [], match: BookingMatch.create({ status: MatchPropose.PENDING, proposeNumber: 1, createdAt: now }, 'match-1'),
      cancBy: null, cancAt: null, cancPostConfirm: null, cancReason: null, courtSize: 4, createdAt: now, updatedAt: now,
    });
    await expect(module.get(PrismaBookingRepository).saveMatch(booking, now)).rejects.toThrow('changed concurrently');
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ updatedAt: new Date(now.getTime() + 1) }),
    }));
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects a stale team update before deleting or upserting teams', async () => {
    const changed = vi.fn().mockResolvedValue({ count: 0 });
    const deleteTeams = vi.fn();
    const updateBooking = vi.fn();
    const transaction = { booking: { updateMany: changed, update: updateBooking }, bookingTeam: { deleteMany: deleteTeams } };
    const module = await Test.createTestingModule({
      providers: [PrismaBookingRepository, {
        provide: PrismaService, useValue: { $transaction: (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction) },
      }],
    }).compile();
    const booking = Booking.reconstitute({
      id: 'booking-1', clubId: 'club-1', courtId: 'court-1', createdById: 'user-1', createdByStaff: false,
      startsAt: now, endsAt: new Date('2026-01-01T11:00:00Z'), price: 10, status: BookingStatus.CONFIRMED,
      teams: [], logs: [], match: null, cancBy: null, cancAt: null, cancPostConfirm: null, cancReason: null,
      courtSize: 4, createdAt: now, updatedAt: now,
    });
    await expect(module.get(PrismaBookingRepository).update(booking, now)).rejects.toThrow('modificata contemporaneamente');
    expect(changed).toHaveBeenCalledWith({
      where: { id: booking.id, updatedAt: now },
      data: { updatedAt: new Date(now.getTime() + 1) },
    });
    expect(deleteTeams).not.toHaveBeenCalled();
    expect(updateBooking).not.toHaveBeenCalled();
  });
});
