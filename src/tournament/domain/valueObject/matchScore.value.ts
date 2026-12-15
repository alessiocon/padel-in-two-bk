import { BadRequestException } from '@nestjs/common';
import { MatchFormat, MatchRules } from '../../../match/domain/valueObject/match.rules.value.js';
import { MatchDomainError } from '../../../match/domain/match-errors.js';
import {
  MatchScore as SharedMatchScore,
  type MatchSetScoreProps,
} from '../../../match/domain/valueObject/match.score.value.js';

export type SetScoreProps = MatchSetScoreProps;

export class MatchScore {
  private constructor(
    private readonly score: SharedMatchScore,
    private readonly format: MatchFormat,
  ) {}

  static create(sets: readonly SetScoreProps[], format: MatchFormat): MatchScore {
    try {
      return new MatchScore(SharedMatchScore.create(sets, MatchRules.fromLegacyFormat(format)), format);
    } catch (error) {
      if (error instanceof MatchDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  static fromDomainScore(score: SharedMatchScore, format: MatchFormat): MatchScore {
    if (score.rules.setsToWin === null) {
      throw new BadRequestException('Il torneo richiede un punteggio in modalità vincolata.');
    }
    return new MatchScore(score, format);
  }

  calculateWinner(team1Id: string, team2Id: string): string | null {
    return this.score.calculateWinner(team1Id, team2Id);
  }

  get value(): SetScoreProps[] {
    return this.score.value.map(set => ({ ...set }));
  }

  get matchFormat(): MatchFormat {
    return this.format;
  }
}
