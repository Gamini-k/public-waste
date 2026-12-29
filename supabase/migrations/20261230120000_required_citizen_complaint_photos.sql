BEGIN;

-- Keep the existing private complaint-images bucket used by dashboards and older reports.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'complaint-images',
  'complaint-images',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Citizens may stage objects only below their own profile UUID. The complaint and
-- references are committed together by the RPC below after all uploads succeed.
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

CREATE OR REPLACE FUNCTION pwm_private.can_delete_unlinked_citizen_evidence(object_name text)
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
    AND pg_catalog.split_part(object_name, '/', 5) = ''
    AND NOT EXISTS (
      SELECT 1
      FROM public.complaint_images AS image
      WHERE image.storage_path = object_name
    );
END;
$function$;

REVOKE ALL ON FUNCTION pwm_private.can_upload_citizen_complaint_photo(text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pwm_private.can_upload_citizen_complaint_photo(text)
  TO authenticated;
REVOKE ALL ON FUNCTION pwm_private.can_delete_unlinked_citizen_evidence(text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pwm_private.can_delete_unlinked_citizen_evidence(text)
  TO authenticated;

DROP POLICY IF EXISTS phase14_complaint_images_read ON storage.objects;
CREATE POLICY phase14_complaint_images_read ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'complaint-images'
  AND pwm_private.can_read_evidence(name)
);

DROP POLICY IF EXISTS phase14_complaint_images_insert ON storage.objects;
CREATE POLICY phase14_complaint_images_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'complaint-images'
  AND pwm_private.can_upload_citizen_complaint_photo(name)
);

DROP POLICY IF EXISTS phase14_complaint_images_delete ON storage.objects;
CREATE POLICY phase14_complaint_images_delete ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'complaint-images'
  AND pwm_private.can_delete_unlinked_citizen_evidence(name)
);

CREATE OR REPLACE FUNCTION public.pwm_submit_citizen_complaint_with_images(
  p_complaint_id uuid,
  p_category_id uuid,
  p_ward_id uuid,
  p_title text,
  p_description text,
  p_address text,
  p_priority text,
  p_incident_at timestamptz,
  p_latitude double precision,
  p_longitude double precision,
  p_location_accuracy_m double precision,
  p_ward_match_method text,
  p_ai_suggested_category text,
  p_ai_confidence double precision,
  p_ai_waste_tags text[],
  p_duplicate_of_complaint_id uuid,
  p_qr_bin_id uuid,
  p_source_channel text,
  p_storage_paths text[]
)
RETURNS public.complaints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := auth.uid();
  inserted_complaint public.complaints;
  path text;
  folders text[];
  object_count integer;
BEGIN
  IF caller_id IS NULL OR NOT public.pwm_is_active_citizen() THEN
    RAISE EXCEPTION 'An active citizen account is required to submit a complaint'
      USING ERRCODE = '42501';
  END IF;

  IF p_storage_paths IS NULL
    OR pg_catalog.cardinality(p_storage_paths) < 1
    OR pg_catalog.cardinality(p_storage_paths) > 5
    OR EXISTS (
      SELECT 1 FROM pg_catalog.unnest(p_storage_paths) AS item(path)
      GROUP BY item.path HAVING pg_catalog.count(*) > 1
    ) THEN
    RAISE EXCEPTION 'Select between one and five complaint photographs';
  END IF;

  FOREACH path IN ARRAY p_storage_paths LOOP
    folders := storage.foldername(path);
    IF folders IS NULL
      OR pg_catalog.array_length(folders, 1) <> 3
      OR folders[1] <> 'citizens'
      OR folders[2] <> caller_id::text
      OR folders[3] <> p_complaint_id::text
      OR pg_catalog.split_part(path, '/', 4) = ''
      OR pg_catalog.split_part(path, '/', 5) <> '' THEN
      RAISE EXCEPTION 'Complaint photo path does not belong to this citizen and report'
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  SELECT pg_catalog.count(*)::integer
    INTO object_count
  FROM storage.objects AS object
  WHERE object.bucket_id = 'complaint-images'
    AND object.name = ANY (p_storage_paths);

  IF object_count <> pg_catalog.cardinality(p_storage_paths) THEN
    RAISE EXCEPTION 'A complaint photograph is missing from private storage';
  END IF;

  INSERT INTO public.complaints (
    id, citizen_id, category_id, ward_id, title, description, address,
    priority, incident_at, latitude, longitude, location_accuracy_m,
    ward_match_method, ai_suggested_category, ai_confidence, ai_waste_tags,
    duplicate_of_complaint_id, qr_bin_id, source_channel
  ) VALUES (
    p_complaint_id, caller_id, p_category_id, p_ward_id, p_title, p_description,
    p_address, p_priority, p_incident_at, p_latitude, p_longitude,
    p_location_accuracy_m, p_ward_match_method, p_ai_suggested_category,
    p_ai_confidence, p_ai_waste_tags, p_duplicate_of_complaint_id, p_qr_bin_id,
    p_source_channel
  )
  RETURNING * INTO inserted_complaint;

  INSERT INTO public.complaint_images (complaint_id, storage_path)
  SELECT p_complaint_id, item.path
  FROM pg_catalog.unnest(p_storage_paths) AS item(path);

  RETURN inserted_complaint;
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_submit_citizen_complaint_with_images(
  uuid, uuid, uuid, text, text, text, text, timestamptz, double precision,
  double precision, double precision, text, text, double precision, text[],
  uuid, uuid, text, text[]
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pwm_submit_citizen_complaint_with_images(
  uuid, uuid, uuid, text, text, text, text, timestamptz, double precision,
  double precision, double precision, text, text, double precision, text[],
  uuid, uuid, text, text[]
) TO authenticated;

COMMIT;
