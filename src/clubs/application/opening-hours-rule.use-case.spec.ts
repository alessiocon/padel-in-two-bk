import { ForbiddenException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { describe, expect, it, vi } from 'vitest';
import { Booking, BookingStatus } from '../../bookings/domain/booking.aggregate.js';
import type { IBookingRepository } from '../../bookings/infrastructure/booking-IRepository.js';
import type { IClockService } from '../../service/interface/IClockService.js';
import { Club } from '../domain/club.aggregate.js';
import { ClubRole } from '../domain/entity/club.member.entity.js';
import type { IClubRepository } from '../infrastructure/club-IRepository.js';
import {
  OpeningHoursRuleChangeService,
  UpdateClubOpeningHoursUseCase,
} from './opening-hours-rule.use-case.js';

describe('opening-hours rule use case', () => {
  it('cancels future bookings made invalid by the update and emits cancellation notifications', async () => {
    const now = new Date('2026-12-20T10:00:00.000Z');
    const memberId = crypto.randomUUID();
    const club = Club.create(
      {
        name: 'Padel Milano',
        email: 'info@padelmilano.it',
        position: 'Milano',
        timezone: 'Europe/Rome',
        racketPrice: 2,
        slotDurationMinutes: 60,
        createdAt: now,
      },
      [
        { userId: crypto.randomUUID(), role: ClubRole.OWNER, permissions: [] },
        { userId: memberId, role: ClubRole.STAFF, permissions: [] },
      ],
      40,
    );
    const booking = Booking.create(
      {
        clubId: club.id,
        courtId: club.courts[0].id,
        createdById: crypto.randomUUID(),
        createdByStaff: false,
        startsAt: new Date('2026-12-21T09:00:00.000Z'),
        endsAt: new Date('2026-12-21T10:00:00.000Z'),
        price: 40,
        status: BookingStatus.CONFIRMED,
        teams: [],
        courtSize: 4,
        createdAt: now,
      },
      { creatorUsername: 'creator', courtName: club.courts[0].name },
    );
    const clubs = {
      findById: vi.fn().mockResolvedValue(club),
      updateOpeningHours: vi.fn().mockImplementation(async (updatedClub: Club) => updatedClub),
    } as unknown as IClubRepository;
    const bookings = {
      findFutureActiveByClub: vi.fn().mockResolvedValue([booking]),
      update: vi.fn().mockResolvedValue({}),
    } as unknown as IBookingRepository;
    const eventEmitter = { emit: vi.fn() } as unknown as EventEmitter2;
    const changeService = new OpeningHoursRuleChangeService(
      clubs,
      bookings,
      { now: () => now } as IClockService,
      eventEmitter,
    );
    const useCase = new UpdateClubOpeningHoursUseCase(changeService);

    const result = await useCase.execute({
      clubId: club.id,
      userId: memberId,
      rules: [{
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        openingTime: '14:00',
        closingTime: '20:00',
        validFrom: null,
        validUntil: null,
        priority: 0,
      }],
    });

    expect(result.cancelledBookings).toBe(1);
    expect(bookings.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: BookingStatus.CANCELLED }),
      booking.updatedAt,
    );
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'booking.cancelled-by-schedule',
      expect.objectContaining({ bookingId: booking.id }),
    );
  });

  it('rejects schedule changes from users who are not club members', async () => {
    const club = Club.create(
      {
        name: 'Padel Milano',
        email: 'info@padelmilano.it',
        position: 'Milano',
        timezone: 'Europe/Rome',
        racketPrice: 2,
        slotDurationMinutes: 60,
        createdAt: new Date(),
      },
      [{ userId: crypto.randomUUID(), role: ClubRole.OWNER, permissions: [] }],
      40,
    );
    const clubs = {
      findById: vi.fn().mockResolvedValue(club),
      updateOpeningHours: vi.fn(),
    } as unknown as IClubRepository;
    const changeService = new OpeningHoursRuleChangeService(
      clubs,
      {} as IBookingRepository,
      { now: () => new Date() } as IClockService,
      { emit: vi.fn() } as unknown as EventEmitter2,
    );
    const useCase = new UpdateClubOpeningHoursUseCase(changeService);

    await expect(useCase.execute({
      clubId: club.id,
      userId: crypto.randomUUID(),
      rules: [{
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        openingTime: '08:00',
        closingTime: '20:00',
        validFrom: null,
        validUntil: null,
        priority: 0,
      }],
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(clubs.updateOpeningHours).not.toHaveBeenCalled();
  });
});
