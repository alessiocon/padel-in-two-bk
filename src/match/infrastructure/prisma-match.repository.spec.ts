import { Test } from '@nestjs/testing';
import { MatchStatus as PrismaMatchStatus } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../database/prisma.service.js';
import { PrismaMatchRepository } from './prisma-match.repository.js';

async function setup() {
  const findMatch = vi.fn();
  const findBookingMatch = vi.fn();
  const module = await Test.createTestingModule({
    providers: [
      PrismaMatchRepository,
      {
        provide: PrismaService,
        useValue: {
          match: { findUnique: findMatch },
          bookingMatch: { findUnique: findBookingMatch },
        },
      },
    ],
  }).compile();

  return { repository: module.get(PrismaMatchRepository), findMatch, findBookingMatch };
}

describe('PrismaMatchRepository.findById', () => {
  it('retrieves and maps the shared match, including its sets', async () => {
    const { repository, findMatch, findBookingMatch } = await setup();
    const id = '00000000-0000-4000-8000-000000000001';
    const date = new Date('2026-01-01T10:00:00Z');
    findMatch.mockResolvedValue({
      id,
      status: PrismaMatchStatus.COMPLETED,
      setsToWin: null,
      winByTwoSets: false,
      maxSetsPerSide: 9,
      winnerSideNumber: 1,
      cancellationReason: null,
      createdAt: date,
      updatedAt: date,
      sets: [{
        id: '00000000-0000-4000-8000-000000000004',
        matchId: id,
        setNumber: 1,
        team1Games: 6,
        team2Games: 4,
      }],
    });

    const match = await repository.findById(id);

    expect(findMatch).toHaveBeenCalledWith({
      where: { id },
      include: { sets: { orderBy: { setNumber: 'asc' } } },
    });
    expect(findBookingMatch).not.toHaveBeenCalled();
    expect(match?.id).toBe(id);
    expect(match?.winnerSideNumber).toBe(1);
    expect(match?.score?.value).toEqual([{ setNumber: 1, team1Games: 6, team2Games: 4 }]);
  });

  it('returns null when the shared match does not exist', async () => {
    const { repository, findMatch, findBookingMatch } = await setup();
    findMatch.mockResolvedValue(null);

    await expect(repository.findById('missing')).resolves.toBeNull();
    expect(findBookingMatch).not.toHaveBeenCalled();
  });
});
