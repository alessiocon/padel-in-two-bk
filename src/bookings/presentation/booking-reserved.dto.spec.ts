import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateBookingDto } from './booking.dto.js';

const input = {
  clubId: '00000000-0000-4000-8000-000000000001',
  courtId: '00000000-0000-4000-8000-000000000002',
  startsAt: '2027-01-01T10:00:00Z',
  slots: 1,
};

describe('CreateBookingDto', () => {
  it('accepts an empty team list for a reservation without participants', async () => {
    const dto = plainToInstance(CreateBookingDto, { ...input, teams: [] });

    expect(await validate(dto)).toEqual([]);
  });

  it('retains the participant validation for an explicitly supplied team', async () => {
    const dto = plainToInstance(CreateBookingDto, {
      ...input,
      teams: [{ teamName: 'Team 1', players: [] }],
    });

    expect(await validate(dto)).not.toEqual([]);
  });
});
