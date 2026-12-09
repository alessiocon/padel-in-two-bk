ALTER TABLE "player_level_history"
ADD COLUMN "won" BOOLEAN,
ADD COLUMN "team_level" DOUBLE PRECISION,
ADD COLUMN "opponent_level" DOUBLE PRECISION,
ADD COLUMN "formula_version" INTEGER,
ADD COLUMN "sequence" INTEGER;

CREATE UNIQUE INDEX "player_level_history_player_id_booking_match_id_key"
ON "player_level_history"("player_id", "booking_match_id");

CREATE UNIQUE INDEX "player_level_history_player_id_sequence_key"
ON "player_level_history"("player_id", "sequence");