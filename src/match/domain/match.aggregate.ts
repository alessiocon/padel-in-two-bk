import { MatchRules } from './valueObject/match.rules.value.js';
import { MatchDomainError } from './match-errors.js';
import { MatchScore, MatchSetScoreProps } from './valueObject/match.score.value.js';

export enum MatchStatus {
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export type MatchProps = {
  readonly id: string;
  readonly status: MatchStatus;
  readonly rules: MatchRules;
  readonly score: MatchScore | null;
  readonly winnerSideNumber: 1 | 2 | null;
  readonly cancellationReason: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

export class Match {
  private constructor(private readonly props: MatchProps) {
    Match.validate(props);
  }

  static create(input: {
    id?: string;
    rules: MatchRules;
    createdAt: Date;
  }): Match {
    return new Match({
      id: input.id ?? crypto.randomUUID(),
      status: MatchStatus.SCHEDULED,
      rules: input.rules,
      score: null,
      winnerSideNumber: null,
      cancellationReason: null,
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
    });
  }

  static reconstitute(props: MatchProps): Match {
    return new Match(props);
  }

  start(updatedAt: Date): Match {
    if (this.props.status !== MatchStatus.SCHEDULED) {
      throw new MatchDomainError('Può essere avviato solo un match programmato.');
    }
    return this.with({ status: MatchStatus.IN_PROGRESS, updatedAt });
  }

  recordResult(sets: readonly MatchSetScoreProps[], updatedAt: Date): Match {
    if (this.props.status !== MatchStatus.IN_PROGRESS) {
      throw new MatchDomainError('Il risultato può essere registrato solo per un match in corso.');
    }
    if (this.props.score) {
      throw new MatchDomainError('Esiste già un risultato provvisorio.');
    }
    const score = MatchScore.create(sets, this.props.rules);
    const winnerSideNumber = score.requireWinnerSideNumber();
    return this.with({
      score,
      winnerSideNumber,
      status: MatchStatus.COMPLETED,
      updatedAt,
    });
  }

  proposeResult(sets: readonly MatchSetScoreProps[], updatedAt: Date): Match {
    if (this.props.status !== MatchStatus.IN_PROGRESS) {
      throw new MatchDomainError('Il risultato può essere proposto solo per un match in corso.');
    }
    if (this.props.score) {
      throw new MatchDomainError('Esiste già un risultato provvisorio.');
    }
    const score = MatchScore.create(sets, this.props.rules);
    score.requireWinnerSideNumber();
    return this.with({ score, updatedAt });
  }

  clearProposedResult(updatedAt: Date): Match {
    if (this.props.status !== MatchStatus.IN_PROGRESS || !this.props.score) {
      throw new MatchDomainError('Non esiste un risultato provvisorio da rimuovere.');
    }
    return this.with({ score: null, updatedAt });
  }

  acceptProposedResult(updatedAt: Date): Match {
    if (this.props.status !== MatchStatus.IN_PROGRESS || !this.props.score) {
      throw new MatchDomainError('Non esiste un risultato provvisorio da accettare.');
    }
    return this.with({
      status: MatchStatus.COMPLETED,
      winnerSideNumber: this.props.score.requireWinnerSideNumber(),
      updatedAt,
    });
  }

  cancel(reason: string | null, updatedAt: Date): Match {
    if (this.props.status === MatchStatus.COMPLETED) {
      throw new MatchDomainError('Un match completato non può essere annullato.');
    }
    return this.with({
      score: null,
      winnerSideNumber: null,
      cancellationReason: reason,
      status: MatchStatus.CANCELLED,
      updatedAt,
    });
  }

  get id(): string { return this.props.id; }
  get status(): MatchStatus { return this.props.status; }
  get rules(): MatchRules { return this.props.rules; }
  get score(): MatchScore | null { return this.props.score; }
  get winnerSideNumber(): 1 | 2 | null { return this.props.winnerSideNumber; }
  get cancellationReason(): string | null { return this.props.cancellationReason; }
  get createdAt(): Date { return new Date(this.props.createdAt); }
  get updatedAt(): Date { return new Date(this.props.updatedAt); }

  toPrimitives(): MatchProps {
    return { ...this.props };
  }

  private with(changes: Partial<MatchProps>): Match {
    return Match.reconstitute({ ...this.props, ...changes });
  }

  private static validate(props: MatchProps): void {
    if (!props.id) {
      throw new MatchDomainError('Il match richiede un identificativo.');
    }
    if (props.status === MatchStatus.COMPLETED && (!props.score || !props.winnerSideNumber)) {
      throw new MatchDomainError('Un match completato deve avere un punteggio e un vincitore.');
    }
    if (props.status !== MatchStatus.COMPLETED && props.winnerSideNumber !== null) {
      throw new MatchDomainError('Un match non completato non può avere un vincitore definitivo.');
    }
    if (props.status === MatchStatus.SCHEDULED && props.score) {
      throw new MatchDomainError('Un match programmato non può avere un punteggio.');
    }
    if (props.status === MatchStatus.IN_PROGRESS && props.score) {
      props.score.requireWinnerSideNumber();
    }
    if (props.status === MatchStatus.CANCELLED && (props.score || props.winnerSideNumber)) {
      throw new MatchDomainError('Un match annullato non può avere un punteggio o un vincitore.');
    }
  }
}
