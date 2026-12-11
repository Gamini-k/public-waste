BEGIN;

ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waste_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wards, public.waste_categories, public.profiles,
  public.complaints, public.complaint_status_history, public.complaint_images,
  public.workers, public.collection_tasks, public.collection_records,
  public.collection_schedules, public.notifications, public.feedback,
  public.activity_logs
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.wards, public.waste_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.wards, public.waste_categories
  TO authenticated;

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone, address) ON public.profiles TO authenticated;

GRANT SELECT ON public.complaints TO authenticated;
GRANT INSERT (
  citizen_id, category_id, ward_id, title, description,
  latitude, longitude, address
) ON public.complaints TO authenticated;
GRANT UPDATE (
  category_id, ward_id, title, description, latitude, longitude, address,
  priority, status, rejection_reason
) ON public.complaints TO authenticated;

GRANT SELECT ON public.complaint_status_history, public.complaint_images
  TO authenticated;
GRANT INSERT (complaint_id, storage_path)
  ON public.complaint_images TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.workers TO authenticated;

GRANT SELECT ON public.collection_tasks TO authenticated;
GRANT INSERT (complaint_id, worker_id, assigned_by)
  ON public.collection_tasks TO authenticated;
GRANT UPDATE (task_status) ON public.collection_tasks TO authenticated;

GRANT SELECT ON public.collection_records TO authenticated;
GRANT INSERT (
  task_id, waste_quantity, quantity_unit, collection_remarks,
  before_image_path, after_image_path
) ON public.collection_records TO authenticated;

GRANT SELECT ON public.collection_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.collection_schedules TO authenticated;

GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

GRANT SELECT ON public.feedback, public.activity_logs TO authenticated;
GRANT INSERT (complaint_id, citizen_id, rating, comments)
  ON public.feedback TO authenticated;

REVOKE ALL ON SEQUENCE public.pwm_complaint_number_seq FROM PUBLIC, anon;
GRANT USAGE ON SEQUENCE public.pwm_complaint_number_seq TO authenticated;

CREATE OR REPLACE FUNCTION public.pwm_can_access_complaint(target_complaint_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.pwm_is_active_admin()
    OR (
      public.pwm_is_active_citizen()
      AND EXISTS (
        SELECT 1
        FROM public.complaints AS c
        WHERE c.id = target_complaint_id
          AND c.citizen_id = auth.uid()
      )
    )
    OR (
      public.pwm_is_active_worker()
      AND EXISTS (
        SELECT 1
        FROM public.collection_tasks AS t
        JOIN public.workers AS w ON w.id = t.worker_id
        WHERE t.complaint_id = target_complaint_id
          AND w.profile_id = auth.uid()
      )
    );
$function$;

REVOKE ALL ON FUNCTION public.pwm_can_access_complaint(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pwm_can_access_complaint(uuid) TO authenticated;

CREATE POLICY pwm_phase7_wards_read_guard
ON public.wards AS RESTRICTIVE
FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY pwm_phase7_wards_insert_guard
ON public.wards AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_wards_update_guard
ON public.wards AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_wards_delete_guard
ON public.wards AS RESTRICTIVE
FOR DELETE TO authenticated
USING (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_categories_read_guard
ON public.waste_categories AS RESTRICTIVE
FOR SELECT TO anon
USING (active);

CREATE POLICY pwm_phase7_categories_read_authenticated_guard
ON public.waste_categories AS RESTRICTIVE
FOR SELECT TO authenticated
USING (active OR public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_categories_insert_guard
ON public.waste_categories AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_categories_update_guard
ON public.waste_categories AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_categories_delete_guard
ON public.waste_categories AS RESTRICTIVE
FOR DELETE TO authenticated
USING (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_profiles_read_guard
ON public.profiles AS RESTRICTIVE
FOR SELECT TO authenticated
USING (id = auth.uid() OR public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_profiles_update_guard
ON public.profiles AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (id = auth.uid() AND public.pwm_is_active_user())
WITH CHECK (id = auth.uid() AND public.pwm_is_active_user());

CREATE POLICY pwm_phase7_complaints_read_guard
ON public.complaints AS RESTRICTIVE
FOR SELECT TO authenticated
USING (
  public.pwm_is_active_admin()
  OR (citizen_id = auth.uid() AND public.pwm_is_active_citizen())
  OR EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    JOIN public.workers AS w ON w.id = t.worker_id
    WHERE t.complaint_id = complaints.id
      AND w.profile_id = auth.uid()
      AND public.pwm_is_active_worker()
  )
);

CREATE POLICY pwm_phase7_complaints_insert_guard
ON public.complaints AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  citizen_id = auth.uid()
  AND public.pwm_is_active_citizen()
  AND status = 'submitted'
  AND priority = 'normal'
  AND rejection_reason IS NULL
);

CREATE POLICY pwm_phase7_complaints_update_guard
ON public.complaints AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_status_history_read_guard
ON public.complaint_status_history AS RESTRICTIVE
FOR SELECT TO authenticated
USING (public.pwm_can_access_complaint(complaint_id));

CREATE POLICY pwm_phase7_images_read_guard
ON public.complaint_images AS RESTRICTIVE
FOR SELECT TO authenticated
USING (public.pwm_can_access_complaint(complaint_id));

CREATE POLICY pwm_phase7_images_insert_guard
ON public.complaint_images AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.complaints AS c
    WHERE c.id = complaint_id
      AND c.citizen_id = auth.uid()
      AND c.status = 'submitted'
      AND public.pwm_is_active_citizen()
  )
);

CREATE POLICY pwm_phase7_workers_read_guard
ON public.workers AS RESTRICTIVE
FOR SELECT TO authenticated
USING (
  (profile_id = auth.uid() AND public.pwm_is_active_worker())
  OR public.pwm_is_active_admin()
);

CREATE POLICY pwm_phase7_workers_insert_guard
ON public.workers AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_workers_update_guard
ON public.workers AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_workers_delete_guard
ON public.workers AS RESTRICTIVE
FOR DELETE TO authenticated
USING (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_tasks_read_guard
ON public.collection_tasks AS RESTRICTIVE
FOR SELECT TO authenticated
USING (
  public.pwm_is_active_admin()
  OR EXISTS (
    SELECT 1
    FROM public.workers AS w
    WHERE w.id = worker_id
      AND w.profile_id = auth.uid()
      AND public.pwm_is_active_worker()
  )
);

CREATE POLICY pwm_phase7_tasks_insert_guard
ON public.collection_tasks AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  public.pwm_is_active_admin()
  AND assigned_by = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.workers AS w
    JOIN public.profiles AS p ON p.id = w.profile_id
    WHERE w.id = worker_id
      AND w.availability_status = 'available'
      AND p.role = 'worker'
      AND p.account_status = 'active'
  )
);

CREATE POLICY pwm_phase7_tasks_update_guard
ON public.collection_tasks AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (
  public.pwm_is_active_admin()
  OR EXISTS (
    SELECT 1
    FROM public.workers AS w
    WHERE w.id = worker_id
      AND w.profile_id = auth.uid()
      AND public.pwm_is_active_worker()
  )
)
WITH CHECK (
  public.pwm_is_active_admin()
  OR EXISTS (
    SELECT 1
    FROM public.workers AS w
    WHERE w.id = worker_id
      AND w.profile_id = auth.uid()
      AND public.pwm_is_active_worker()
  )
);

CREATE POLICY pwm_phase7_records_read_guard
ON public.collection_records AS RESTRICTIVE
FOR SELECT TO authenticated
USING (
  public.pwm_is_active_admin()
  OR EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    WHERE t.id = task_id
      AND public.pwm_can_access_complaint(t.complaint_id)
  )
);

CREATE POLICY pwm_phase7_records_insert_guard
ON public.collection_records AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (public.pwm_is_assigned_worker(task_id));

CREATE POLICY pwm_phase7_schedules_read_guard
ON public.collection_schedules AS RESTRICTIVE
FOR SELECT TO anon
USING (schedule_status = 'scheduled');

CREATE POLICY pwm_phase7_schedules_read_authenticated_guard
ON public.collection_schedules AS RESTRICTIVE
FOR SELECT TO authenticated
USING (schedule_status = 'scheduled' OR public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_schedules_insert_guard
ON public.collection_schedules AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_schedules_update_guard
ON public.collection_schedules AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_schedules_delete_guard
ON public.collection_schedules AS RESTRICTIVE
FOR DELETE TO authenticated
USING (public.pwm_is_active_admin());

CREATE POLICY pwm_phase7_notifications_read_guard
ON public.notifications AS RESTRICTIVE
FOR SELECT TO authenticated
USING (user_id = auth.uid() AND public.pwm_is_active_user());

CREATE POLICY pwm_phase7_notifications_update_guard
ON public.notifications AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND public.pwm_is_active_user())
WITH CHECK (user_id = auth.uid() AND public.pwm_is_active_user());

CREATE POLICY pwm_phase7_feedback_read_guard
ON public.feedback AS RESTRICTIVE
FOR SELECT TO authenticated
USING (
  public.pwm_is_active_admin()
  OR (citizen_id = auth.uid() AND public.pwm_is_active_citizen())
);

CREATE POLICY pwm_phase7_feedback_insert_guard
ON public.feedback AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  citizen_id = auth.uid()
  AND public.pwm_is_active_citizen()
  AND EXISTS (
    SELECT 1
    FROM public.complaints AS c
    WHERE c.id = complaint_id
      AND c.citizen_id = auth.uid()
      AND c.status = 'resolved'
  )
);

CREATE POLICY pwm_phase7_activity_logs_read_guard
ON public.activity_logs AS RESTRICTIVE
FOR SELECT TO authenticated
USING (public.pwm_is_active_admin());

CREATE FUNCTION public.pwm_admin_set_profile_access(
  target_profile_id uuid,
  target_role text,
  target_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  previous_role text;
  previous_status text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'An active administrator is required for this operation';
  END IF;

  IF target_profile_id IS NULL
    OR target_role IS NULL
    OR target_role NOT IN ('citizen', 'worker')
    OR target_status IS NULL
    OR target_status NOT IN ('active', 'suspended', 'disabled') THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Invalid profile access values';
  END IF;

  SELECT p.role, p.account_status
  INTO previous_role, previous_status
  FROM public.profiles AS p
  WHERE p.id = target_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0002',
      MESSAGE = 'Profile not found';
  END IF;

  IF previous_role = 'admin' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'Administrator roles must be managed by the project owner';
  END IF;

  IF previous_role = target_role AND previous_status = target_status THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET role = target_role,
      account_status = target_status
  WHERE id = target_profile_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'profile_access_updated',
    'profile',
    target_profile_id,
    pg_catalog.jsonb_build_object(
      'previous_role', previous_role,
      'new_role', target_role,
      'previous_status', previous_status,
      'new_status', target_status
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_admin_set_profile_access(uuid, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pwm_admin_set_profile_access(uuid, text, text)
  TO authenticated;

CREATE SCHEMA IF NOT EXISTS pwm_private AUTHORIZATION postgres;
ALTER SCHEMA pwm_private OWNER TO postgres;
REVOKE ALL ON SCHEMA pwm_private FROM PUBLIC;
GRANT USAGE ON SCHEMA pwm_private TO anon, authenticated;

CREATE FUNCTION pwm_private.can_upload_citizen_evidence(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  folders text[];
  complaint_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.pwm_is_active_citizen() THEN
    RETURN false;
  END IF;

  folders := storage.foldername(object_name);
  IF folders IS NULL
    OR pg_catalog.array_length(folders, 1) <> 3
    OR folders[1] <> 'citizens'
    OR folders[2] <> auth.uid()::text
    OR folders[3] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    OR pg_catalog.split_part(object_name, '/', 4) = ''
    OR pg_catalog.split_part(object_name, '/', 5) <> '' THEN
    RETURN false;
  END IF;

  complaint_id := folders[3]::uuid;
  RETURN EXISTS (
    SELECT 1
    FROM public.complaints AS c
    WHERE c.id = complaint_id
      AND c.citizen_id = auth.uid()
      AND c.status = 'submitted'
  );
END;
$function$;

CREATE FUNCTION pwm_private.can_upload_worker_evidence(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  folders text[];
  task_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.pwm_is_active_worker() THEN
    RETURN false;
  END IF;

  folders := storage.foldername(object_name);
  IF folders IS NULL
    OR pg_catalog.array_length(folders, 1) <> 3
    OR folders[1] <> 'workers'
    OR folders[2] <> auth.uid()::text
    OR folders[3] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    OR pg_catalog.split_part(object_name, '/', 4) = ''
    OR pg_catalog.split_part(object_name, '/', 5) <> '' THEN
    RETURN false;
  END IF;

  task_id := folders[3]::uuid;
  RETURN EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    JOIN public.workers AS w ON w.id = t.worker_id
    WHERE t.id = task_id
      AND w.profile_id = auth.uid()
      AND t.task_status IN ('assigned', 'in_progress')
  );
END;
$function$;

CREATE FUNCTION pwm_private.can_read_evidence(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  folders text[];
  evidence_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  folders := storage.foldername(object_name);
  IF folders IS NULL
    OR pg_catalog.array_length(folders, 1) <> 3
    OR pg_catalog.split_part(object_name, '/', 4) = ''
    OR pg_catalog.split_part(object_name, '/', 5) <> '' THEN
    RETURN false;
  END IF;

  IF folders[3] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN false;
  END IF;
  evidence_id := folders[3]::uuid;

  IF folders[1] = 'citizens'
    AND folders[2] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.complaints AS c
      WHERE c.id = evidence_id
        AND c.citizen_id = folders[2]::uuid
        AND public.pwm_can_access_complaint(c.id)
    );
  END IF;

  IF folders[1] = 'workers'
    AND folders[2] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.collection_tasks AS t
      JOIN public.workers AS w ON w.id = t.worker_id
      WHERE t.id = evidence_id
        AND w.profile_id = folders[2]::uuid
        AND public.pwm_can_access_complaint(t.complaint_id)
    );
  END IF;

  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION pwm_private.can_upload_citizen_evidence(text)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION pwm_private.can_upload_worker_evidence(text)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION pwm_private.can_read_evidence(text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION pwm_private.can_upload_citizen_evidence(text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION pwm_private.can_upload_worker_evidence(text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION pwm_private.can_read_evidence(text)
  TO authenticated;

INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
  'pwm-complaint-evidence',
  'pwm-complaint-evidence',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Supabase manages RLS on storage.objects. Do not alter the managed table here;
-- the policies below are applied to its existing RLS configuration.

CREATE POLICY pwm_evidence_select_allowed
ON storage.objects AS PERMISSIVE
FOR SELECT TO authenticated
USING (
  bucket_id = 'pwm-complaint-evidence'
  AND pwm_private.can_read_evidence(name)
);

CREATE POLICY pwm_evidence_select_guard
ON storage.objects AS RESTRICTIVE
FOR SELECT TO authenticated
USING (
  bucket_id <> 'pwm-complaint-evidence'
  OR pwm_private.can_read_evidence(name)
);

CREATE POLICY pwm_evidence_select_deny_anon
ON storage.objects AS RESTRICTIVE
FOR SELECT TO anon
USING (bucket_id <> 'pwm-complaint-evidence');

CREATE POLICY pwm_evidence_insert_allowed
ON storage.objects AS PERMISSIVE
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'pwm-complaint-evidence'
  AND (
    pwm_private.can_upload_citizen_evidence(name)
    OR pwm_private.can_upload_worker_evidence(name)
  )
);

CREATE POLICY pwm_evidence_insert_guard
ON storage.objects AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id <> 'pwm-complaint-evidence'
  OR (
    pwm_private.can_upload_citizen_evidence(name)
    OR pwm_private.can_upload_worker_evidence(name)
  )
);

CREATE POLICY pwm_evidence_insert_deny_anon
ON storage.objects AS RESTRICTIVE
FOR INSERT TO anon
WITH CHECK (bucket_id <> 'pwm-complaint-evidence');

CREATE POLICY pwm_evidence_update_guard
ON storage.objects AS RESTRICTIVE
FOR UPDATE TO anon, authenticated
USING (bucket_id <> 'pwm-complaint-evidence')
WITH CHECK (bucket_id <> 'pwm-complaint-evidence');

CREATE POLICY pwm_evidence_delete_guard
ON storage.objects AS RESTRICTIVE
FOR DELETE TO anon, authenticated
USING (bucket_id <> 'pwm-complaint-evidence');

COMMIT;
