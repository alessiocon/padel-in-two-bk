DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM booking_teams WHERE team_number NOT IN (1, 2)) OR
     EXISTS (SELECT 1 FROM booking_teams GROUP BY booking_id, team_number HAVING COUNT(*) > 1) THEN
    RAISE EXCEPTION 'Cannot use team numbers as sides: invalid or duplicate team number';
  END IF;

  IF EXISTS (
    SELECT 1 FROM booking_matches b
    LEFT JOIN booking_teams t1 ON t1.booking_id = b.booking_id AND t1.team_number = 1
    LEFT JOIN booking_teams t2 ON t2.booking_id = b.booking_id AND t2.team_number = 2
    WHERE t1.id IS DISTINCT FROM b.side_1_team_id
       OR t2.id IS DISTINCT FROM b.side_2_team_id
       OR (SELECT COUNT(*) FROM booking_teams t WHERE t.booking_id = b.booking_id) <> 2
       OR (b.propose_by_team_id IS NOT NULL AND b.propose_by_team_id NOT IN (t1.id, t2.id))
  ) THEN
    RAISE EXCEPTION 'Cannot use team numbers as sides: inconsistent match teams or proposing team';
  END IF;
END $$;

ALTER TABLE booking_teams
  ADD CONSTRAINT booking_teams_team_number_check CHECK (team_number IN (1, 2));
DROP INDEX booking_teams_booking_id_team_number_idx;
CREATE UNIQUE INDEX booking_teams_booking_id_team_number_key ON booking_teams (booking_id, team_number);

ALTER TABLE booking_matches
  DROP CONSTRAINT booking_matches_side1_team_fkey,
  DROP CONSTRAINT booking_matches_side2_team_fkey,
  DROP CONSTRAINT booking_matches_distinct_teams_check,
  DROP CONSTRAINT booking_matches_propose_team_check,
  DROP CONSTRAINT booking_matches_propose_by_team_id_fkey,
  ADD CONSTRAINT booking_matches_proposing_team_fkey
    FOREIGN KEY (booking_id, propose_by_team_id)
    REFERENCES booking_teams (booking_id, id) ON DELETE NO ACTION ON UPDATE CASCADE,
  DROP COLUMN side_1_team_id,
  DROP COLUMN side_2_team_id;
