CREATE TYPE "match_mode" AS ENUM ('flexible', 'constrained');

CREATE TABLE "matches" (
  "id" UUID NOT NULL,
  "side_1_id" UUID,
  "side_2_id" UUID,
  "status" "match_status" NOT NULL DEFAULT 'scheduled',
  "mode" "match_mode" NOT NULL,
  "sets_to_win" INTEGER NOT NULL,
  "win_by_two_sets" BOOLEAN NOT NULL,
  "max_sets_to_win" INTEGER NOT NULL,
  "winner_side_number" INTEGER,
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "matches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "matches_distinct_sides" CHECK (
    "side_1_id" IS NULL OR "side_2_id" IS NULL OR "side_1_id" <> "side_2_id"
  ),
  CONSTRAINT "matches_valid_rules" CHECK (
    ("mode" = 'flexible' AND "sets_to_win" = 1 AND NOT "win_by_two_sets" AND "max_sets_to_win" = 9)
    OR
    ("mode" = 'constrained' AND "sets_to_win" BETWEEN 1 AND 9
      AND "max_sets_to_win" BETWEEN "sets_to_win" AND 9
      AND ("win_by_two_sets" OR "max_sets_to_win" = "sets_to_win"))
  ),
  CONSTRAINT "matches_valid_winner" CHECK (
    ("status" = 'completed' AND "winner_side_number" IS NOT NULL AND "winner_side_number" IN (1, 2))
    OR ("status" <> 'completed' AND "winner_side_number" IS NULL)
  )
);

CREATE TABLE "match_sets" (
  "id" UUID NOT NULL,
  "match_id" UUID NOT NULL,
  "set_number" INTEGER NOT NULL,
  "team1_games" INTEGER NOT NULL,
  "team2_games" INTEGER NOT NULL,
  CONSTRAINT "match_sets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "match_sets_valid_score" CHECK (
    "set_number" > 0 AND "team1_games" BETWEEN 0 AND 9
    AND "team2_games" BETWEEN 0 AND 9 AND "team1_games" <> "team2_games"
  ),
  CONSTRAINT "match_sets_match_id_fkey" FOREIGN KEY ("match_id")
    REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "match_sets_match_id_set_number_key" ON "match_sets"("match_id", "set_number");
