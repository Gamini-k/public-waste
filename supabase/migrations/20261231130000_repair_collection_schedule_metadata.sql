BEGIN;

ALTER TABLE public.collection_schedules
  ADD COLUMN IF NOT EXISTS collection_area text,
  ADD COLUMN IF NOT EXISTS task_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.collection_schedules'::regclass
      AND conname = 'collection_schedules_coordinates_pair'
  ) THEN
    ALTER TABLE public.collection_schedules
      ADD CONSTRAINT collection_schedules_coordinates_pair CHECK (
        (latitude IS NULL AND longitude IS NULL)
        OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
      );
  END IF;
END;
$migration$;

NOTIFY pgrst, 'reload schema';

COMMIT;
