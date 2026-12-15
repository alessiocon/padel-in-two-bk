import { describe, expect, it } from 'vitest';
import { Match } from '../match.aggregate.js';
import { MatchDomainError } from '../match-errors.js';
import { MatchFormat, MatchRules } from '../valueObject/match.rules.value.js';
import { MatchScore } from '../valueObject/match.score.value.js';
import { BookingMatchScore } from '../../../bookings/domain/valueObject/booking.score.value.js';
import { MatchScore as TournamentMatchScore } from '../../../tournament/domain/valueObject/matchScore.value.js';

const set = (setNumber: number, team1Games: number, team2Games: number) => ({
  setNumber,
  team1Games,
  team2Games,
});

describe('Match domain', () => {
  it('keeps a proposed score provisional until approval, or clears it without changing match identity', () => {
    const time = new Date('2026-01-01T10:00:00Z');
    const match = Match.create({ rules: MatchRules.flexible(), createdAt: time })
      .start(time);
    const proposed = match.proposeResult([set(1, 6, 4)], time);
    expect(proposed.status).toBe('IN_PROGRESS');
    expect(proposed.winnerSideNumber).toBeNull();
    expect(proposed.score?.value).toEqual([set(1, 6, 4)]);
    expect(() => proposed.proposeResult([set(1, 4, 6)], time)).toThrow('già un risultato');
    expect(() => proposed.recordResult([set(1, 4, 6)], time)).toThrow('già un risultato');

    const cleared = proposed.clearProposedResult(time);
    expect(cleared.id).toBe(match.id);
    expect(cleared.score).toBeNull();
    expect(cleared.proposeResult([set(1, 4, 6)], time).acceptProposedResult(time).winnerSideNumber).toBe(2);
    const accepted = proposed.acceptProposedResult(time);
    expect(accepted.status).toBe('COMPLETED');
    expect(accepted.winnerSideNumber).toBe(1);
    expect(() => accepted.clearProposedResult(time)).toThrow();
    expect(() => match.proposeResult([set(1, 6, 4), set(2, 4, 6)], time))
      .toThrow('non determina un vincitore');
  });

  it('derives flexible and constrained behavior from the set threshold', () => {
    const flexible = MatchRules.flexible();
    const constrained = MatchRules.constrained({ setsToWin: 3 });
    const sets = [
      set(1, 6, 2), set(2, 6, 2), set(3, 6, 2), set(4, 2, 6), set(5, 2, 6),
    ];

    expect(flexible.setsToWin).toBeNull();
    expect(flexible.maxSetsPerSide).toBe(9);
    expect(MatchScore.create(sets, flexible).requireWinnerSideNumber()).toBe(1);
    expect(MatchScore.create(sets.slice(0, 3), constrained).requireWinnerSideNumber()).toBe(1);
    expect(() => MatchScore.create(sets, constrained)).toThrow('successivi alla vittoria');
  });

  it('accepts 9-8 in flexible scoring, but rejects a tenth set won by either side', () => {
    const sets = Array.from({ length: 17 }, (_, index) =>
      set(index + 1, index % 2 === 0 ? 6 : 2, index % 2 === 0 ? 2 : 6),
    );
    const flexible = MatchRules.flexible();

    expect(MatchScore.create(sets, flexible).requireWinnerSideNumber()).toBe(1);
    expect(() => MatchScore.create([...sets, set(18, 6, 2)], flexible))
      .toThrow('più di 9 set vinti');
    const reversed = sets.map(value => ({
      ...value,
      team1Games: value.team2Games,
      team2Games: value.team1Games,
    }));
    expect(MatchScore.create(reversed, flexible).requireWinnerSideNumber()).toBe(2);
    expect(() => MatchScore.create([...reversed, set(18, 2, 6)], flexible))
      .toThrow('più di 9 set vinti');
  });

  it('accepts five sets for a flexible booking while enforcing tournament rules', () => {
    const sets = [set(1, 6, 2), set(2, 4, 6), set(3, 6, 3), set(4, 3, 6), set(5, 6, 4)];
    const score = BookingMatchScore.create(sets);

    expect(score.calculateWinnerTeamNumber()).toBe(1);
    expect(() => TournamentMatchScore.create(sets, MatchFormat.BEST_OF_3))
      .toThrow('successivi alla vittoria');
  });

  it('supports a constrained match that requires a two-set advantage until its configured cap', () => {
    const rules = MatchRules.constrained({
      setsToWin: 3,
      winByTwoSets: true,
      maxSetsPerSide: 4,
    });

    expect(() =>
      MatchScore.create(
        [set(1, 6, 1), set(2, 6, 2), set(3, 4, 6), set(4, 4, 6), set(5, 6, 4)],
        rules,
      ).requireWinnerSideNumber(),
    )
      .toThrow('non determina un vincitore');

    const cappedResult = MatchScore.create(
      [set(1, 6, 1), set(2, 6, 2), set(3, 4, 6), set(4, 4, 6), set(5, 6, 2), set(6, 4, 6), set(7, 6, 3)],
      rules,
    );
    expect(cappedResult.requireWinnerSideNumber()).toBe(1);
  });

  it('rejects sets played after a constrained match has already been won', () => {
    expect(() =>
      MatchScore.create([set(1, 6, 2), set(2, 6, 3), set(3, 6, 4)], MatchRules.fromLegacyFormat(MatchFormat.BEST_OF_3)),
    ).toThrow('successivi alla vittoria');
  });

  it('requires an actual winner before completing and never assigns a winner when cancelled', () => {
    const scheduled = Match.create({
      rules: MatchRules.flexible(),
      createdAt: new Date('2026-01-01T10:00:00Z'),
    });
    const inProgress = scheduled.start(new Date('2026-01-01T10:01:00Z'));

    expect(() => inProgress.recordResult([set(1, 6, 3), set(2, 4, 6)], new Date())).toThrow(MatchDomainError);

    const cancelled = inProgress.cancel('no-show', new Date());
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.winnerSideNumber).toBeNull();
    expect(cancelled.score).toBeNull();
  });

  it('rejects flexible results with more than nine sets won by a side', () => {
    const sets = Array.from({ length: 19 }, (_, index) =>
      set(index + 1, index % 2 === 0 ? 6 : 2, index % 2 === 0 ? 2 : 6),
    );

    expect(() => MatchScore.create(sets, MatchRules.flexible())).toThrow('più di 9 set vinti');
  });

  it('accepts a set with a two-game margin or an implicit tie-break, up to nine games per side', () => {
    const scores = [
      [4, 2],
      [8, 6],
      [9, 7],
      [7, 6],
      [9, 8],
    ];

    for (const [team1Games, team2Games] of scores) {
      expect(() =>
        MatchScore.create([set(1, team1Games, team2Games)], MatchRules.flexible()),
      ).not.toThrow();
    }

    expect(() =>
      MatchScore.create([set(1, 10, 8)], MatchRules.flexible()),
    ).toThrow('non può superare 9');
    expect(() =>
      MatchScore.create([set(1, 5, 5)], MatchRules.flexible()),
    ).toThrow('parità');
  });
});
