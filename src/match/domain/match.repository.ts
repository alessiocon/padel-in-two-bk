import type { Match } from './match.aggregate.js';

export const MATCH_REPOSITORY = Symbol('MATCH_REPOSITORY');

export interface MatchRepository {
  findById(id: string): Promise<Match | null>;
  create(match: Match): Promise<void>;
  save(match: Match, expectedUpdatedAt: Date): Promise<void>;
}
