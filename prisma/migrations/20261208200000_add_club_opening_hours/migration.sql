CREATE TABLE "club_opening_hours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL,
    "weekdays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "opening_time" VARCHAR(5) NOT NULL,
    "closing_time" VARCHAR(5) NOT NULL,
    "valid_from" DATE,
    "valid_until" DATE,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "club_opening_hours_pkey" PRIMARY KEY ("id")
);

INSERT INTO "club_opening_hours" (
    "club_id",
    "weekdays",
    "opening_time",
    "closing_time",
    "priority",
    "updated_at"
)
SELECT
    "id",
    ARRAY[1, 2, 3, 4, 5, 6, 7]::INTEGER[],
    "opening_time",
    "closing_time",
    0,
    CURRENT_TIMESTAMP
FROM "clubs";

ALTER TABLE "club_opening_hours"
ADD CONSTRAINT "club_opening_hours_club_id_fkey"
FOREIGN KEY ("club_id") REFERENCES "clubs"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "club_opening_hours_club_id_priority_idx"
ON "club_opening_hours"("club_id", "priority");

ALTER TABLE "clubs"
DROP COLUMN "opening_time",
DROP COLUMN "closing_time";
