DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM matches m
    LEFT JOIN booking_matches b ON b.id = m.id
    WHERE b.id IS NULL AND (m.side_1_id IS NOT NULL OR m.side_2_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Cannot remove match sides: unassociated matches still contain side IDs';
  END IF;

  IF EXISTS (
    SELECT 1 FROM booking_matches b
    LEFT JOIN matches m ON m.id = b.id
    LEFT JOIN booking_teams t1 ON t1.id = m.side_1_id AND t1.booking_id = b.booking_id AND t1.team_number = 1
    LEFT JOIN booking_teams t2 ON t2.id = m.side_2_id AND t2.booking_id = b.booking_id AND t2.team_number = 2
    WHERE t1.id IS NULL OR t2.id IS NULL OR t1.id = t2.id
       OR (b.propose_by_team_id IS NOT NULL AND b.propose_by_team_id NOT IN (t1.id, t2.id))
       OR (SELECT COUNT(*) FROM booking_teams t WHERE t.booking_id = b.booking_id) <> 2
  ) THEN
    RAISE EXCEPTION 'Cannot move match sides: booking teams are missing or inconsistent';
  END IF;
END $$;

ALTER TABLE booking_matches
  ADD COLUMN side_1_team_id UUID,
  ADD COLUMN side_2_team_id UUID,
  ADD COLUMN side_1_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN side_2_number INTEGER NOT NULL DEFAULT 2;

UPDATE booking_matches b
SET side_1_team_id = m.side_1_id, side_2_team_id = m.side_2_id
FROM matches m WHERE m.id = b.id;

ALTER TABLE booking_matches
  ALTER COLUMN side_1_team_id SET NOT NULL,
  ALTER COLUMN side_2_team_id SET NOT NULL,
  ADD CONSTRAINT booking_matches_side_numbers_check CHECK (side_1_number = 1 AND side_2_number = 2),
  ADD CONSTRAINT booking_matches_distinct_teams_check CHECK (side_1_team_id <> side_2_team_id),
  ADD CONSTRAINT booking_matches_propose_team_check CHECK (
    propose_by_team_id IS NULL OR propose_by_team_id IN (side_1_team_id, side_2_team_id)
  );

CREATE UNIQUE INDEX booking_teams_booking_id_id_team_number_key
  ON booking_teams (booking_id, id, team_number);

ALTER TABLE booking_matches
  ADD CONSTRAINT booking_matches_side1_team_fkey
    FOREIGN KEY (booking_id, side_1_team_id, side_1_number)
    REFERENCES booking_teams (booking_id, id, team_number) ON DELETE NO ACTION ON UPDATE CASCADE,
  ADD CONSTRAINT booking_matches_side2_team_fkey
    FOREIGN KEY (booking_id, side_2_team_id, side_2_number)
    REFERENCES booking_teams (booking_id, id, team_number) ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE matches DROP CONSTRAINT matches_distinct_sides;
ALTER TABLE matches DROP COLUMN side_1_id, DROP COLUMN side_2_id;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'booking_matches'::regclass
      AND conname = 'booking_matches_id_match_fkey') THEN
    ALTER TABLE booking_matches RENAME CONSTRAINT booking_matches_id_match_fkey TO booking_matches_id_fkey;
  END IF;
END $$;
