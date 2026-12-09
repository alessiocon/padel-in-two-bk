import { BadRequestException } from "@nestjs/common";
import { PlayerLevelHistory } from "./entity/player.level.history.js";

export type PlayerProps = {
  readonly id: string;
  readonly userId: string;
  readonly level: number;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly setsWon: number;
  readonly setsLost: number;
  readonly gamesWon: number;
  readonly gamesLost: number;
  readonly reliabilityScore: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly levelHistory: PlayerLevelHistory[];
};

export class Player {
  private constructor(private props: PlayerProps) {
    Player.validate(props);
  }

  static create(
    userId: string,
    time: Date,
    id = crypto.randomUUID(),
  ): Player {
    return new Player({
      id,
      userId,
      level: 0,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      gamesWon: 0,
      gamesLost: 0,
      reliabilityScore: 100.00,
      createdAt: time,
      updatedAt: time,
      levelHistory: []
    });
  }

  static reconstitute(props: PlayerProps): Player {
    return new Player(props);
  }

  get id(): string { return this.props.id; }
  get userId(): string { return this.props.userId; }
  get level(): number { return this.props.level; }
  get matchesPlayed(): number { return this.props.matchesPlayed; }
  get wins(): number { return this.props.wins; }
  get losses(): number { return this.props.losses; }
  get setsWon(): number { return this.props.setsWon; }
  get setsLost(): number { return this.props.setsLost; }
  get gamesWon(): number { return this.props.gamesWon; }
  get gamesLost(): number { return this.props.gamesLost; }
  get reliabilityScore(): number { return this.props.reliabilityScore; }
  get levelHistory(): PlayerLevelHistory[] { return this.props.levelHistory; }
  get createdAt(): Date { return new Date(this.props.createdAt); }
  get updatedAt(): Date { return new Date(this.props.updatedAt); }

  public recordMatchResult(input: {
    bookingMatchId: string;
    won: boolean;
    setsWon: number;
    setsLost: number;
    gamesWon: number;
    gamesLost: number;
    teamLevel: number;
    opponentLevel: number | null;
    completedAt: Date;
  }): Player {
    const matchTotals = [input.setsWon, input.setsLost, input.gamesWon, input.gamesLost];
    if (!input.bookingMatchId || matchTotals.some(value => !Number.isInteger(value) || value < 0) ||
      !Number.isFinite(input.teamLevel) || input.teamLevel < 0 || input.teamLevel > 7 ||
      (input.opponentLevel !== null && (!Number.isFinite(input.opponentLevel) || input.opponentLevel < 0 || input.opponentLevel > 7))) {
      throw new BadRequestException('Dati del risultato non validi.');
    }
    if (this.props.levelHistory.some(history => history.bookingMatchId === input.bookingMatchId)) {
      throw new BadRequestException('Il risultato della partita è già stato registrato per questo giocatore.');
    }

    const ratedMatches = this.levelHistory.filter(history => history.won !== null && history.opponentLevel !== null).length;
    const factor = ratedMatches < 10 ? 0.4 : ratedMatches < 30 ? 0.2 : 0.1;
    const expectedScore = input.opponentLevel === null
      ? null
      : 1 / (1 + 10 ** ((input.opponentLevel - input.teamLevel) / 2));
    const level = expectedScore === null
      ? this.level
      : Math.round(Math.min(7, Math.max(0, this.level + factor * ((input.won ? 1 : 0) - expectedScore))) * 100) / 100;
    const history = PlayerLevelHistory.create({
      playerId: this.id,
      bookingMatchId: input.bookingMatchId,
      levelBefore: this.level,
      levelAfter: level,
      won: input.won,
      teamLevel: input.teamLevel,
      opponentLevel: input.opponentLevel,
    }, undefined, input.completedAt);

    return new Player({
      ...this.props,
      matchesPlayed: this.props.matchesPlayed + 1,
      wins: input.won ? this.props.wins + 1 : this.props.wins,
      losses: input.won ? this.props.losses : this.props.losses + 1,
      setsWon: this.props.setsWon + input.setsWon,
      setsLost: this.props.setsLost + input.setsLost,
      gamesWon: this.props.gamesWon + input.gamesWon,
      gamesLost: this.props.gamesLost + input.gamesLost,
      level,
      updatedAt: input.completedAt,
      levelHistory: [...this.props.levelHistory, history],
    });
  }

  public updateReliability(newScore: number, updatedAt: Date): Player {
    if (newScore < 0 || newScore > 100) {
      throw new BadRequestException("Il punteggio di affidabilità deve essere compreso tra 0 e 100.");
    }

    return new Player({
      ...this.props,
      reliabilityScore: newScore,
      updatedAt,
    });
  }

  public toPrimitives() {
    return { ...this.props };
  }

  private static validate(props: PlayerProps): void {
    if (!props.id || !props.userId) {
      throw new Error('Player requires an id and a associated userId');
    }
    if (!Number.isFinite(props.level) || props.level < 0 || props.level > 7) {
      throw new Error('Player level must be between 0 and 7');
    }
  }
}