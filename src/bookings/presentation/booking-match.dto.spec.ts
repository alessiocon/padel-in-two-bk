import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { BookingResultProposeDto } from './booking.dto.js';

describe('BookingResultProposeDto', () => {
  it('accepts a result without a match format', async () => {
    const dto = plainToInstance(BookingResultProposeDto, {
      isStaff: false,
      matches: [{ setNumber: 1, team1Games: 6, team2Games: 4 }],
    });

    expect(await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    expect(dto).not.toHaveProperty('format');
  });

  it('rejects the obsolete format field under strict whitelist validation', async () => {
    const dto = plainToInstance(BookingResultProposeDto, {
      isStaff: false,
      matches: [{ setNumber: 1, team1Games: 6, team2Games: 4 }],
      format: 'SINGLE_SET',
    });

    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.some(error => error.property === 'format')).toBe(true);
  });
});
