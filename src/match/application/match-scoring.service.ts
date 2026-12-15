import { BadRequestException, Injectable } from '@nestjs/common';
import { MatchDomainError } from '../domain/match-errors.js';
import { MatchRules } from '../domain/valueObject/match.rules.value.js';
import { MatchScore, MatchSetScoreProps } from '../domain/valueObject/match.score.value.js';

@Injectable()
export class MatchScoringService {
  createFlexibleScore(sets: readonly MatchSetScoreProps[]): MatchScore {
    return this.createScore(sets, MatchRules.flexible());
  }

  createConstrainedScore(
    sets: readonly MatchSetScoreProps[],
    rules: MatchRules,
  ): MatchScore {
    return this.createScore(sets, rules);
  }

  private createScore(sets: readonly MatchSetScoreProps[], rules: MatchRules): MatchScore {
    try {
      return MatchScore.create(sets, rules);
    } catch (error) {
      if (error instanceof MatchDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
