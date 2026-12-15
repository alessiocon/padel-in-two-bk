import { describe, expect, it } from 'vitest';
import { BookingMatch, MatchPropose } from './entity/booking.match.entity.js';

const createdAt = new Date('2026-01-01T10:00:00Z');
const input = {
  status: MatchPropose.PENDING,
  proposeNumber: 1,
  createdAt,
};

describe('BookingMatch proposal metadata', () => {
  it('keeps only metadata when accepting or rejecting a proposal', () => {
    const match = BookingMatch.create(input, 'match-1');
    expect(match.toPrimitives()).not.toHaveProperty('winnerTeamNumber');
    expect(match.toPrimitives()).not.toHaveProperty('score');

    for (const [accepted, expected] of [[true, MatchPropose.ACCEPTED], [false, MatchPropose.DECLINED]] as const) {
      const updated = match.acceptOrDeclienPropose(accepted);
      expect(updated.id).toBe(match.id);
      expect(updated.status).toBe(expected);
    }
    expect(match.status).toBe(MatchPropose.PENDING);
  });

  it('retains the match identity when a proposal is removed', () => {
    const match = BookingMatch.create(input, 'match-1').remove();
    expect(match.id).toBe('match-1');
    expect(match.status).toBe(MatchPropose.REMOVED);
    expect(match.toPrimitives()).not.toHaveProperty('side1TeamId');
    expect(match.toPrimitives()).not.toHaveProperty('side2TeamId');
  });
});
