-- Citizen complaint photos are uploaded before the complaint row exists.
-- Allow only active citizens to stage files under their own report UUID.
CREATE OR REPLACE FUNCTION pwm_private.can_upload_citizen_complaint_photo(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  folders text[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.pwm_is_active_citizen() THEN
    RETURN false;
  END IF;

  folders := storage.foldername(object_name);
  RETURN folders IS NOT NULL
    AND pg_catalog.array_length(folders, 1) = 3
    AND folders[1] = 'citizens'
    AND folders[2] = auth.uid()::text
    AND folders[3] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND pg_catalog.split_part(object_name, '/', 4) <> ''
    AND pg_catalog.split_part(object_name, '/', 5) = '';
END;
$function$;

REVOKE ALL ON FUNCTION pwm_private.can_upload_citizen_complaint_photo(text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pwm_private.can_upload_citizen_complaint_photo(text)
  TO authenticated;

DROP POLICY IF EXISTS phase14_complaint_images_insert ON storage.objects;
CREATE POLICY phase14_complaint_images_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'complaint-images'
  AND pwm_private.can_upload_citizen_complaint_photo(name)
);

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg', 'image/png', 'image/webp',
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
]::text[]
WHERE id = 'complaint-images';
