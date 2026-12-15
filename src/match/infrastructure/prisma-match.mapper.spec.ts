import { MatchStatus as PrismaMatchStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { Match } from '../domain/match.aggregate.js';
import { MatchRules } from '../domain/valueObject/match.rules.value.js';
import { PrismaMatchMapper, type PersistedMatch } from './prisma-match.mapper.js';

const createdAt = new Date('2026-01-01T10:00:00Z');

function persistedMatch(): PersistedMatch {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    status: PrismaMatchStatus.COMPLETED,
    setsToWin: null,
    winByTwoSets: false,
    maxSetsPerSide: 9,
    winnerSideNumber: 1,
    cancellationReason: null,
    createdAt,
    updatedAt: new Date('2026-01-01T11:00:00Z'),
    sets: [{
      id: '00000000-0000-4000-8000-000000000004',
      matchId: '00000000-0000-4000-8000-000000000001',
      setNumber: 1,
      team1Games: 7,
      team2Games: 6,
    }],
  };
}

describe('PrismaMatchMapper', () => {
  it('reconstitutes a proposed score without assigning a definitive winner', () => {
    const match = PrismaMatchMapper.toDomain({
      ...persistedMatch(),
      status: PrismaMatchStatus.IN_PROGRESS,
      winnerSideNumber: null,
    });
    expect(match.score?.value).toEqual([{ setNumber: 1, team1Games: 7, team2Games: 6 }]);
    expect(match.winnerSideNumber).toBeNull();
    expect(PrismaMatchMapper.toPersistence(match)).toMatchObject({
      status: PrismaMatchStatus.IN_PROGRESS,
      winnerSideNumber: null,
    });
  });

  it('reconstitutes the score and winner from the shared match', () => {
    const match = PrismaMatchMapper.toDomain(persistedMatch());

    expect(match.winnerSideNumber).toBe(1);
    expect(match.score?.value).toEqual([{ setNumber: 1, team1Games: 7, team2Games: 6 }]);
    expect(PrismaMatchMapper.toPersistence(match)).not.toHaveProperty('side1Id');
    expect(PrismaMatchMapper.toPersistence(match)).not.toHaveProperty('side2Id');
  });

  it('rejects a persisted winner that disagrees with the score', () => {
    expect(() => PrismaMatchMapper.toDomain({ ...persistedMatch(), winnerSideNumber: 2 }))
      .toThrow('non corrisponde al punteggio');
  });

  it('rejects invalid flexible rules read from persistence', () => {
    expect(() => PrismaMatchMapper.toDomain({ ...persistedMatch(), winByTwoSets: true }))
      .toThrow('regole persistite');
    expect(() => PrismaMatchMapper.toDomain({ ...persistedMatch(), maxSetsPerSide: 8 }))
      .toThrow('regole persistite');
  });

  it('reconstitutes a constrained threshold and advantage limit', () => {
    const match = PrismaMatchMapper.toDomain({
      ...persistedMatch(),
      status: PrismaMatchStatus.IN_PROGRESS,
      setsToWin: 3,
      winByTwoSets: true,
      maxSetsPerSide: 4,
      winnerSideNumber: null,
      sets: [],
    });

    expect(match.rules.setsToWin).toBe(3);
    expect(match.rules.winByTwoSets).toBe(true);
    expect(match.rules.maxSetsPerSide).toBe(4);
    expect(PrismaMatchMapper.toPersistence(match)).toMatchObject({
      setsToWin: 3,
      winByTwoSets: true,
      maxSetsPerSide: 4,
    });
  });

  it('rejects invalid constrained rules read from persistence', () => {
    expect(() => PrismaMatchMapper.toDomain({
      ...persistedMatch(),
      setsToWin: 3,
      winByTwoSets: false,
      maxSetsPerSide: 4,
    })).toThrow();
    expect(() => PrismaMatchMapper.toDomain({
      ...persistedMatch(),
      setsToWin: 10,
    })).toThrow();
  });

  it('maps effective rules and the final score for persistence', () => {
    const match = Match.create({
      rules: MatchRules.flexible(),
      createdAt,
    })
      .start(new Date('2026-01-01T10:01:00Z'))
      .recordResult([{ setNumber: 1, team1Games: 4, team2Games: 2 }], new Date('2026-01-01T11:00:00Z'));

    expect(PrismaMatchMapper.toPersistence(match)).toMatchObject({
      status: PrismaMatchStatus.COMPLETED,
      setsToWin: null,
      maxSetsPerSide: 9,
      winnerSideNumber: 1,
      sets: { create: [{ setNumber: 1, team1Games: 4, team2Games: 2 }] },
    });
  });
});
