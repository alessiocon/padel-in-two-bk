import { BadRequestException } from '@nestjs/common';
import { MatchRules } from '../../../match/domain/valueObject/match.rules.value.js';
import { MatchDomainError } from '../../../match/domain/match-errors.js';
import {
  MatchScore,
  type MatchSetScoreProps,
} from '../../../match/domain/valueObject/match.score.value.js';

export class BookingMatchScore {
  private constructor(private readonly score: MatchScore) {}

  static create(sets: readonly MatchSetScoreProps[]): BookingMatchScore {
    try {
      return new BookingMatchScore(MatchScore.create(sets, MatchRules.flexible()));
    } catch (error) {
      if (error instanceof MatchDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  static fromDomainScore(score: MatchScore): BookingMatchScore {
    if (score.rules.setsToWin !== null) {
      throw new BadRequestException('Il booking richiede un punteggio in modalità flessibile.');
    }
    return new BookingMatchScore(score);
  }

  calculateWinnerTeamNumber(): number {
    try {
      return this.score.requireWinnerSideNumber();
    } catch (error) {
      if (error instanceof MatchDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  get value(): ReadonlyArray<MatchSetScoreProps> {
    return this.score.value;
  }

}
