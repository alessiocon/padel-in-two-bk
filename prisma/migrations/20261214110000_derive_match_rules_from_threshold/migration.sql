ALTER TABLE "matches" DROP CONSTRAINT "matches_valid_rules";
ALTER TABLE "matches" ALTER COLUMN "sets_to_win" DROP NOT NULL;
UPDATE "matches" SET "sets_to_win" = NULL WHERE "mode" = 'flexible';
ALTER TABLE "matches" DROP COLUMN "mode";
ALTER TABLE "matches" RENAME COLUMN "max_sets_to_win" TO "max_sets_per_side";

ALTER TABLE "matches" ADD CONSTRAINT "matches_valid_rules" CHECK (
  ("sets_to_win" IS NULL AND NOT "win_by_two_sets" AND "max_sets_per_side" = 9)
  OR
  ("sets_to_win" IS NOT NULL AND "sets_to_win" BETWEEN 1 AND 9
    AND "max_sets_per_side" BETWEEN "sets_to_win" AND 9
    AND ("win_by_two_sets" OR "max_sets_per_side" = "sets_to_win"))
);

DROP TYPE "match_mode";
