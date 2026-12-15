import { MatchDomainError } from '../match-errors.js';

export enum MatchFormat {
  SINGLE_SET = 'SINGLE_SET',
  BEST_OF_3 = 'BEST_OF_3',
}

export type MatchRulesProps = {
  setsToWin: number | null;
  winByTwoSets: boolean;
  maxSetsPerSide: number;
};

export class MatchRules {
  private constructor(
    public readonly setsToWin: number | null,
    public readonly winByTwoSets: boolean,
    public readonly maxSetsPerSide: number,
  ) {}

  static flexible(): MatchRules {
    return new MatchRules(null, false, 9);
  }

  static constrained(input: {
    setsToWin: number;
    winByTwoSets?: boolean;
    maxSetsPerSide?: number;
  }): MatchRules {
    const winByTwoSets = input.winByTwoSets ?? false;
    const maxSetsPerSide = input.maxSetsPerSide ?? input.setsToWin;

    if (!Number.isInteger(input.setsToWin) || input.setsToWin < 1 || input.setsToWin > 9) {
      throw new MatchDomainError('The number of sets to win must be between 1 and 9.');
    }

    if (
      !Number.isInteger(maxSetsPerSide) ||
      maxSetsPerSide < input.setsToWin ||
      maxSetsPerSide > 9
    ) {
      throw new MatchDomainError('The maximum sets to win must be between the target and 9.');
    }

    if (!winByTwoSets && maxSetsPerSide !== input.setsToWin) {
      throw new MatchDomainError('A maximum sets-to-win limit is only valid when requiring a two-set advantage.');
    }

    return new MatchRules(input.setsToWin, winByTwoSets, maxSetsPerSide);
  }

  static fromLegacyFormat(format: MatchFormat): MatchRules {
    switch (format) {
      case MatchFormat.SINGLE_SET:
        return MatchRules.constrained({ setsToWin: 1 });
      case MatchFormat.BEST_OF_3:
        return MatchRules.constrained({ setsToWin: 2 });
    }
  }
}
