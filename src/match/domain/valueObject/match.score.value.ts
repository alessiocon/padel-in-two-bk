import { MatchRules } from './match.rules.value.js';
import { MatchDomainError } from '../match-errors.js';

export type MatchSetScoreProps = {
  readonly setNumber: number;
  readonly team1Games: number;
  readonly team2Games: number;
};

export class MatchScore {
  private constructor(
    private readonly sets: ReadonlyArray<MatchSetScoreProps>,
    public readonly rules: MatchRules,
  ) {}

  static create(sets: readonly MatchSetScoreProps[], rules: MatchRules): MatchScore {
    MatchScore.validate(sets, rules);
    return new MatchScore(sets.map(set => ({ ...set })), rules);
  }

  private static validate(sets: readonly MatchSetScoreProps[], rules: MatchRules): void {
    if (sets.length === 0) {
      throw new MatchDomainError('Il risultato deve contenere almeno un set.');
    }

    let team1SetsWon = 0;
    let team2SetsWon = 0;
    let winnerReachedAt: number | null = null;

    sets.forEach((set, index) => {
      if (set.setNumber !== index + 1) {
        throw new MatchDomainError(
          `Sequenza set non valida: atteso set numero ${index + 1}, ricevuto ${set.setNumber}.`,
        );
      }

      if (
        !Number.isInteger(set.team1Games) ||
        !Number.isInteger(set.team2Games) ||
        set.team1Games < 0 ||
        set.team2Games < 0
      ) {
        throw new MatchDomainError('Il numero di game deve essere un intero non negativo.');
      }

      MatchScore.validateSet(set);

      if (set.team1Games > set.team2Games) {
        team1SetsWon++;
      } else {
        team2SetsWon++;
      }

      if (rules.setsToWin === null) {
        if (team1SetsWon > rules.maxSetsPerSide || team2SetsWon > rules.maxSetsPerSide) {
          throw new MatchDomainError('In modalità flessibile non si possono registrare più di 9 set vinti.');
        }
        return;
      }

      if (winnerReachedAt !== null) {
        throw new MatchDomainError('Non è possibile registrare set successivi alla vittoria del match.');
      }

      const difference = Math.abs(team1SetsWon - team2SetsWon);
      const targetReached = Math.max(team1SetsWon, team2SetsWon) >= rules.setsToWin;
      const maxReached = Math.max(team1SetsWon, team2SetsWon) >= rules.maxSetsPerSide;

      if (targetReached && (!rules.winByTwoSets || difference >= 2 || maxReached)) {
        winnerReachedAt = index + 1;
      }
    });
  }

  private static validateSet(set: MatchSetScoreProps): void {
    const maxGames = Math.max(set.team1Games, set.team2Games);
    const minGames = Math.min(set.team1Games, set.team2Games);

    if (maxGames < 3) {
      throw new MatchDomainError('Il numero di game in un set non può essere inferiore a 3.');
    }
    if (maxGames > 9) {
      throw new MatchDomainError('Il numero di game in un set non può superare 9.');
    }
    if (maxGames === minGames) {
      throw new MatchDomainError('Un set non può terminare in parità.');
    }
  }

  winnerSideNumber(): 1 | 2 | null {
    let team1SetsWon = 0;
    let team2SetsWon = 0;

    for (const set of this.sets) {
      if (set.team1Games > set.team2Games) {
        team1SetsWon++;
      } else {
        team2SetsWon++;
      }

      if (this.rules.setsToWin === null) {
        continue;
      }

      const difference = Math.abs(team1SetsWon - team2SetsWon);
      const targetReached = Math.max(team1SetsWon, team2SetsWon) >= this.rules.setsToWin;
      const maxReached = Math.max(team1SetsWon, team2SetsWon) >= this.rules.maxSetsPerSide;
      if (targetReached && (!this.rules.winByTwoSets || difference >= 2 || maxReached)) {
        return team1SetsWon > team2SetsWon ? 1 : 2;
      }
    }

    if (team1SetsWon === team2SetsWon) {
      return null;
    }
    if (this.rules.setsToWin === null) {
      return team1SetsWon > team2SetsWon ? 1 : 2;
    }
    return null;
  }

  requireWinnerSideNumber(): 1 | 2 {
    const winner = this.winnerSideNumber();
    if (winner === null) {
      throw new MatchDomainError('Il punteggio non determina un vincitore: è necessario risolvere la parità.');
    }
    return winner;
  }

  calculateWinner(team1Id: string, team2Id: string): string | null {
    const winner = this.winnerSideNumber();
    return winner === 1 ? team1Id : winner === 2 ? team2Id : null;
  }

  get value(): ReadonlyArray<MatchSetScoreProps> {
    return this.sets.map(set => ({ ...set }));
  }
}
