ALTER TABLE booking_matches
  DROP CONSTRAINT booking_matches_side1_team_fkey,
  DROP CONSTRAINT booking_matches_side2_team_fkey,
  DROP CONSTRAINT booking_matches_side_numbers_check;

DROP INDEX booking_teams_booking_id_id_team_number_key;

ALTER TABLE booking_matches
  DROP COLUMN side_1_number,
  DROP COLUMN side_2_number;

CREATE UNIQUE INDEX booking_teams_booking_id_id_key
  ON booking_teams (booking_id, id);

ALTER TABLE booking_matches
  ADD CONSTRAINT booking_matches_side1_team_fkey
    FOREIGN KEY (booking_id, side_1_team_id)
    REFERENCES booking_teams (booking_id, id) ON DELETE NO ACTION ON UPDATE CASCADE,
  ADD CONSTRAINT booking_matches_side2_team_fkey
    FOREIGN KEY (booking_id, side_2_team_id)
    REFERENCES booking_teams (booking_id, id) ON DELETE NO ACTION ON UPDATE CASCADE;
