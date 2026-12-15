-- This migration can run before the match-link migration on a fresh database.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = to_regclass('booking_matches')
      AND conname = 'booking_matches_id_match_fkey'
  ) THEN
    ALTER TABLE "booking_matches" RENAME CONSTRAINT "booking_matches_id_match_fkey" TO "booking_matches_id_fkey";
  END IF;
END $$;
