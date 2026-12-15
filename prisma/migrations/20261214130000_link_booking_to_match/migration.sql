-- Refuse data that cannot be represented faithfully by the Match aggregate.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM booking_matches b JOIN matches m ON m.id = b.id) THEN
    RAISE EXCEPTION 'Cannot migrate booking matches: match ID collision';
  END IF;
  IF EXISTS (SELECT 1 FROM booking_match_sets b JOIN match_sets m ON m.id = b.id) THEN
    RAISE EXCEPTION 'Cannot migrate booking matches: set ID collision';
  END IF;
  IF EXISTS (
    SELECT 1 FROM booking_matches b
    WHERE (SELECT COUNT(*) FROM booking_teams t WHERE t.booking_id = b.booking_id AND t.team_number = 1) <> 1
       OR (SELECT COUNT(*) FROM booking_teams t WHERE t.booking_id = b.booking_id AND t.team_number = 2) <> 1
       OR (SELECT COUNT(*) FROM booking_teams t WHERE t.booking_id = b.booking_id) <> 2
  ) THEN
    RAISE EXCEPTION 'Cannot migrate booking matches: exactly two numbered teams are required';
  END IF;
  IF EXISTS (
    SELECT 1 FROM booking_matches b
    LEFT JOIN booking_match_sets s ON s.match_id = b.id
    GROUP BY b.id, b.status, b.winner_team_number
    HAVING COUNT(s.id) = 0 OR MIN(s.set_number) <> 1 OR MAX(s.set_number) <> COUNT(s.id)
       OR COUNT(*) FILTER (WHERE s.team1_games < 0 OR s.team2_games < 0
         OR GREATEST(s.team1_games, s.team2_games) > 9
         OR GREATEST(s.team1_games, s.team2_games) < 3 OR s.team1_games = s.team2_games) > 0
       OR COUNT(*) FILTER (WHERE s.team1_games > s.team2_games) > 9
       OR COUNT(*) FILTER (WHERE s.team2_games > s.team1_games) > 9
       OR COUNT(*) FILTER (WHERE s.team1_games > s.team2_games) = COUNT(*) FILTER (WHERE s.team2_games > s.team1_games)
       OR b.winner_team_number IS DISTINCT FROM
         CASE WHEN COUNT(*) FILTER (WHERE s.team1_games > s.team2_games) >
                        COUNT(*) FILTER (WHERE s.team2_games > s.team1_games) THEN 1 ELSE 2 END
  ) THEN
    RAISE EXCEPTION 'Cannot migrate booking matches: invalid score, sequence or winner';
  END IF;
  IF EXISTS (SELECT 1 FROM booking_matches WHERE status = 'declined') THEN
    RAISE EXCEPTION 'Cannot migrate declined booking matches without discarding their legacy scores; archive and reconcile them first';
  END IF;
END $$;

INSERT INTO matches (id, side_1_id, side_2_id, status, sets_to_win, win_by_two_sets,
                     max_sets_per_side, winner_side_number, created_at, updated_at)
SELECT b.id, t1.id, t2.id,
       CASE WHEN b.status = 'accepted' THEN 'completed'::match_status ELSE 'in_progress'::match_status END,
       NULL, false, 9, CASE WHEN b.status = 'accepted' THEN b.winner_team_number ELSE NULL END,
       b.created_at, b.updated_at
FROM booking_matches b
JOIN booking_teams t1 ON t1.booking_id = b.booking_id AND t1.team_number = 1
JOIN booking_teams t2 ON t2.booking_id = b.booking_id AND t2.team_number = 2;

INSERT INTO match_sets (id, match_id, set_number, team1_games, team2_games)
SELECT id, match_id, set_number, team1_games, team2_games FROM booking_match_sets;

ALTER TABLE booking_matches ADD CONSTRAINT booking_matches_id_match_fkey
  FOREIGN KEY (id) REFERENCES matches(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE booking_matches DROP COLUMN winner_team_number;
DROP TABLE booking_match_sets;
ALTER TYPE match_propose ADD VALUE 'removed';
