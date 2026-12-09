import { describe, expect, it } from 'vitest';
import { Club } from './club.aggregate.js';
import { ClubRole } from './entity/club.member.entity.js';
import { OpeningHoursViolationError } from './opening-hours-errors.js';

const club = Club.create(
  {
    name: 'Padel Milano',
    email: 'info@padelmilano.it',
    position: 'Milano',
    timezone: 'Europe/Rome',
    racketPrice: 2,
    slotDurationMinutes: 60,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
  },
  [{ userId: crypto.randomUUID(), role: ClubRole.OWNER, permissions: [] }],
  40,
);

const standardRules = [
  { weekdays: [1, 2, 3, 4, 5], openingTime: '08:00', closingTime: '11:00', validFrom: null, validUntil: null, priority: 0 },
  { weekdays: [1, 2, 3, 4, 5], openingTime: '14:00', closingTime: '20:00', validFrom: null, validUntil: null, priority: 0 },
  { weekdays: [6, 7], openingTime: '09:00', closingTime: '12:00', validFrom: null, validUntil: null, priority: 0 },
];

describe('Club opening hours', () => {
  it('supports separate recurring intervals and excludes breaks between them', () => {
    club.replaceOpeningHours(standardRules);
    const courtId = club.courts[0].id;

    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-21T08:00:00+01:00',
      '2026-12-21T09:00:00+01:00',
    )).not.toThrow();
    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-21T11:00:00+01:00',
      '2026-12-21T12:00:00+01:00',
    )).toThrow(OpeningHoursViolationError);
  });

  it('uses the highest exceptional priority instead of lower-priority or standard windows', () => {
    club.replaceOpeningHours([
      ...standardRules,
      { weekdays: [5], openingTime: '10:00', closingTime: '13:00', validFrom: '2026-12-25', validUntil: '2026-12-25', priority: 1 },
      { weekdays: [5], openingTime: '13:00', closingTime: '17:00', validFrom: '2026-12-25', validUntil: '2026-12-25', priority: 1 },
      { weekdays: [5], openingTime: '18:00', closingTime: '20:00', validFrom: '2026-12-25', validUntil: '2026-12-25', priority: 2 },
    ]);
    const courtId = club.courts[0].id;

    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T18:00:00+01:00',
      '2026-12-25T19:00:00+01:00',
    )).not.toThrow();
    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T10:00:00+01:00',
      '2026-12-25T11:00:00+01:00',
    )).toThrow(OpeningHoursViolationError);
    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T08:00:00+01:00',
      '2026-12-25T09:00:00+01:00',
    )).toThrow(OpeningHoursViolationError);
  });

  it('combines multiple exceptional intervals at the same priority', () => {
    club.replaceOpeningHours([
      ...standardRules,
      { weekdays: [5], openingTime: '10:00', closingTime: '14:00', validFrom: '2026-12-25', validUntil: '2026-12-25', priority: 1 },
      { weekdays: [5], openingTime: '13:00', closingTime: '17:00', validFrom: '2026-12-25', validUntil: '2026-12-25', priority: 1 },
    ]);
    const courtId = club.courts[0].id;

    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T13:00:00+01:00',
      '2026-12-25T14:00:00+01:00',
    )).not.toThrow();
    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T15:00:00+01:00',
      '2026-12-25T16:00:00+01:00',
    )).not.toThrow();
    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T08:00:00+01:00',
      '2026-12-25T09:00:00+01:00',
    )).toThrow(OpeningHoursViolationError);
  });

  it('accepts any integer priority and closes booking availability when all rules are removed', () => {
    club.replaceOpeningHours([
      { weekdays: [5], openingTime: '13:00', closingTime: '18:00', validFrom: '2026-12-25', validUntil: '2026-12-25', priority: -1 },
    ]);
    const courtId = club.courts[0].id;

    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T13:00:00+01:00',
      '2026-12-25T14:00:00+01:00',
    )).not.toThrow();

    club.clearOpeningHours();
    expect(() => club.validateCourtSlot(
      courtId,
      '2026-12-25T13:00:00+01:00',
      '2026-12-25T14:00:00+01:00',
    )).toThrow(OpeningHoursViolationError);
  });
});
