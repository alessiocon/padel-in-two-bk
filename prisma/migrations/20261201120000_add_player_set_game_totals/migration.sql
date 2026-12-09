ALTER TABLE "players"
ADD COLUMN "sets_won" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "sets_lost" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "games_won" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "games_lost" INTEGER NOT NULL DEFAULT 0;

WITH player_matches AS (
  SELECT DISTINCT
    booking_players."player_id",
    booking_teams."team_number",
    booking_matches."id" AS "match_id"
  FROM "booking_players"
  INNER JOIN "booking_teams" ON booking_teams."id" = booking_players."team_id"
  INNER JOIN "bookings" ON bookings."id" = booking_teams."booking_id"
  INNER JOIN "booking_matches" ON booking_matches."booking_id" = bookings."id"
  WHERE booking_players."player_id" IS NOT NULL
    AND booking_players."status" = 'ACCEPTED'
    AND bookings."status" = 'end'
    AND booking_matches."status" = 'accepted'
), match_totals AS (
  SELECT
    player_matches."player_id",
    player_matches."match_id",
    COUNT(*) FILTER (
      WHERE CASE player_matches."team_number"
        WHEN 1 THEN booking_match_sets."team1_games" > booking_match_sets."team2_games"
        ELSE booking_match_sets."team2_games" > booking_match_sets."team1_games"
      END
    )::INTEGER AS "sets_won",
    COUNT(*) FILTER (
      WHERE CASE player_matches."team_number"
        WHEN 1 THEN booking_match_sets."team1_games" < booking_match_sets."team2_games"
        ELSE booking_match_sets."team2_games" < booking_match_sets."team1_games"
      END
    )::INTEGER AS "sets_lost",
    SUM(CASE player_matches."team_number"
      WHEN 1 THEN booking_match_sets."team1_games"
      ELSE booking_match_sets."team2_games"
    END)::INTEGER AS "games_won",
    SUM(CASE player_matches."team_number"
      WHEN 1 THEN booking_match_sets."team2_games"
      ELSE booking_match_sets."team1_games"
    END)::INTEGER AS "games_lost"
  FROM player_matches
  INNER JOIN "booking_match_sets" ON booking_match_sets."match_id" = player_matches."match_id"
  GROUP BY player_matches."player_id", player_matches."match_id"
), player_totals AS (
  SELECT
    "player_id",
    SUM("sets_won")::INTEGER AS "sets_won",
    SUM("sets_lost")::INTEGER AS "sets_lost",
    SUM("games_won")::INTEGER AS "games_won",
    SUM("games_lost")::INTEGER AS "games_lost"
  FROM match_totals
  GROUP BY "player_id"
)
UPDATE "players"
SET
  "sets_won" = player_totals."sets_won",
  "sets_lost" = player_totals."sets_lost",
  "games_won" = player_totals."games_won",
  "games_lost" = player_totals."games_lost"
FROM player_totals
WHERE players."id" = player_totals."player_id";