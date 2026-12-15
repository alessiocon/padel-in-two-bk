import {
  MatchStatus as PrismaMatchStatus,
  type Match as PrismaMatch,
  type MatchSet as PrismaMatchSet,
  type Prisma,
} from '@prisma/client';
import { Match, MatchStatus } from '../domain/match.aggregate.js';
import { MatchRules } from '../domain/valueObject/match.rules.value.js';
import { MatchScore } from '../domain/valueObject/match.score.value.js';

export type PersistedMatch = PrismaMatch & { sets: PrismaMatchSet[] };

const domainStatus: Record<PrismaMatchStatus, MatchStatus> = {
  [PrismaMatchStatus.SCHEDULED]: MatchStatus.SCHEDULED,
  [PrismaMatchStatus.IN_PROGRESS]: MatchStatus.IN_PROGRESS,
  [PrismaMatchStatus.COMPLETED]: MatchStatus.COMPLETED,
  [PrismaMatchStatus.CANCELLED]: MatchStatus.CANCELLED,
};

const prismaStatus: Record<MatchStatus, PrismaMatchStatus> = {
  [MatchStatus.SCHEDULED]: PrismaMatchStatus.SCHEDULED,
  [MatchStatus.IN_PROGRESS]: PrismaMatchStatus.IN_PROGRESS,
  [MatchStatus.COMPLETED]: PrismaMatchStatus.COMPLETED,
  [MatchStatus.CANCELLED]: PrismaMatchStatus.CANCELLED,
};

export class PrismaMatchMapper {
  static toDomain(raw: PersistedMatch): Match {
    const rules = raw.setsToWin === null
      ? MatchRules.flexible()
      : MatchRules.constrained({
          setsToWin: raw.setsToWin,
          winByTwoSets: raw.winByTwoSets,
          maxSetsPerSide: raw.maxSetsPerSide,
        });
    if (
      rules.setsToWin !== raw.setsToWin ||
      rules.winByTwoSets !== raw.winByTwoSets ||
      rules.maxSetsPerSide !== raw.maxSetsPerSide
    ) {
      throw new Error(`Le regole persistite del match ${raw.id} non sono valide.`);
    }

    const sets = [...raw.sets]
      .sort((left, right) => left.setNumber - right.setNumber)
      .map(set => ({
        setNumber: set.setNumber,
        team1Games: set.team1Games,
        team2Games: set.team2Games,
      }));
    const score = sets.length > 0 ? MatchScore.create(sets, rules) : null;
    if (raw.winnerSideNumber !== null && raw.winnerSideNumber !== 1 && raw.winnerSideNumber !== 2) {
      throw new Error(`Il vincitore persistito del match ${raw.id} non è valido.`);
    }
    if (score && raw.status === PrismaMatchStatus.COMPLETED && raw.winnerSideNumber !== score.winnerSideNumber()) {
      throw new Error(`Il vincitore persistito del match ${raw.id} non corrisponde al punteggio.`);
    }

    return Match.reconstitute({
      id: raw.id,
      status: domainStatus[raw.status],
      rules,
      score,
      winnerSideNumber: raw.winnerSideNumber,
      cancellationReason: raw.cancellationReason,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }

  static toPersistence(match: Match): Prisma.MatchUncheckedCreateInput {
    const value = match.toPrimitives();
    return {
      id: value.id,
      status: prismaStatus[value.status],
      setsToWin: value.rules.setsToWin,
      winByTwoSets: value.rules.winByTwoSets,
      maxSetsPerSide: value.rules.maxSetsPerSide,
      winnerSideNumber: value.winnerSideNumber,
      cancellationReason: value.cancellationReason,
      createdAt: value.createdAt,
      updatedAt: value.updatedAt,
      sets: {
        create: value.score?.value.map(set => ({
          setNumber: set.setNumber,
          team1Games: set.team1Games,
          team2Games: set.team2Games,
        })) ?? [],
      },
    };
  }
}
