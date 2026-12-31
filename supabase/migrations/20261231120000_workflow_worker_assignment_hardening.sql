BEGIN;

-- Exact role-scoped worker lookup for complaint and task assignment dropdowns.
-- This RPC keeps worker/profile joins out of the browser and prevents Ward
-- Admin accounts from seeing workers outside their authorized wards.
CREATE OR REPLACE FUNCTION public.pwm_get_assignable_workers(
  target_ward_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  profile_id uuid,
  employee_number text,
  ward_id uuid,
  availability_status text,
  full_name text,
  email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required to view assignable workers';
  END IF;

  IF target_ward_id IS NOT NULL AND NOT public.pwm_can_manage_ward(target_ward_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Target ward is outside your administrative permissions';
  END IF;

  RETURN QUERY
  SELECT w.id,
         w.profile_id,
         w.employee_number,
         w.ward_id,
         w.availability_status,
         p.full_name,
         p.email
  FROM public.workers AS w
  JOIN public.profiles AS p ON p.id = w.profile_id
  WHERE p.role = 'worker'
    AND p.account_status = 'active'
    AND w.availability_status = 'available'
    AND (
      public.pwm_is_super_admin()
      OR (
        w.ward_id IS NOT NULL
        AND public.pwm_can_manage_ward(w.ward_id)
        AND (target_ward_id IS NULL OR w.ward_id = target_ward_id)
      )
    )
  ORDER BY w.employee_number;
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_get_assignable_workers(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_get_assignable_workers(uuid)
  TO authenticated;

-- Recreate the named Ward Admin dashboard RPC so deployed databases that are
-- missing migration 20261217140000 or have a stale schema cache get the exact
-- function required by the Ward Admin UI.
CREATE OR REPLACE FUNCTION public.pwm_get_ward_admin_dashboard(
  from_date date,
  to_date date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.pwm_is_active_ward_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Active Ward Admin access is required for this dashboard';
  END IF;

  IF from_date IS NULL OR to_date IS NULL OR from_date > to_date THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'A valid dashboard date range is required';
  END IF;

  WITH assigned_wards AS (
    SELECT w.*
    FROM public.wards AS w
    JOIN public.ward_admins AS wa ON wa.ward_id = w.id
    WHERE wa.profile_id = auth.uid()
      AND w.is_active = true
      AND public.pwm_can_manage_ward(w.id)
  ),
  scoped_complaints AS (
    SELECT c.*
    FROM public.complaints AS c
    JOIN assigned_wards AS aw ON aw.id = c.ward_id
    WHERE c.created_at >= from_date::timestamptz
      AND c.created_at < (to_date + 1)::timestamptz
  ),
  scoped_tasks AS (
    SELECT t.*
    FROM public.collection_tasks AS t
    JOIN scoped_complaints AS c ON c.id = t.complaint_id
  ),
  scoped_records AS (
    SELECT r.*, t.complaint_id
    FROM public.collection_records AS r
    JOIN scoped_tasks AS t ON t.id = r.task_id
  ),
  summary AS (
    SELECT
      (SELECT count(*) FROM assigned_wards) AS total_wards,
      (SELECT count(*) FROM public.profiles p
       JOIN assigned_wards aw ON aw.id = p.ward_id
       WHERE p.role = 'citizen' AND p.account_status = 'active') AS total_citizens,
      (SELECT count(*) FROM public.workers w
       JOIN public.profiles p ON p.id = w.profile_id
       JOIN assigned_wards aw ON aw.id = w.ward_id
       WHERE p.role = 'worker' AND p.account_status = 'active') AS total_workers,
      (SELECT count(*) FROM scoped_complaints) AS total_complaints,
      (SELECT count(*) FROM scoped_complaints
       WHERE status IN ('submitted', 'under_review', 'reopened')) AS pending_complaints,
      (SELECT count(*) FROM scoped_complaints WHERE status = 'in_progress') AS in_progress_complaints,
      (SELECT count(*) FROM scoped_complaints WHERE status = 'resolved') AS resolved_complaints,
      (SELECT count(*) FROM scoped_tasks
       WHERE task_status IN ('assigned', 'in_progress')) AS assigned_tasks,
      (SELECT count(*) FROM scoped_tasks WHERE task_status = 'completed') AS completed_tasks,
      (SELECT count(*) FROM public.workers w
       JOIN public.profiles p ON p.id = w.profile_id
       JOIN assigned_wards aw ON aw.id = w.ward_id
       WHERE p.role = 'worker' AND p.account_status = 'active'
         AND w.availability_status <> 'on_leave') AS active_workers,
      (SELECT count(*) FROM scoped_records) AS collection_records,
      (SELECT coalesce(sum(CASE r.quantity_unit
        WHEN 'kg' THEN r.waste_quantity
        WHEN 'tonne' THEN r.waste_quantity * 1000
        ELSE 0 END), 0) FROM scoped_records r) AS collected_kg
  ),
  ward_rows AS (
    SELECT aw.id AS ward_id, aw.ward_number, aw.ward_name,
      (SELECT count(*) FROM public.profiles p
       WHERE p.ward_id = aw.id AND p.role = 'citizen' AND p.account_status = 'active') AS citizens,
      (SELECT count(*) FROM public.workers w
       JOIN public.profiles p ON p.id = w.profile_id
       WHERE w.ward_id = aw.id AND p.role = 'worker' AND p.account_status = 'active') AS workers,
      (SELECT count(*) FROM scoped_complaints c WHERE c.ward_id = aw.id) AS complaints,
      (SELECT count(*) FROM scoped_complaints c WHERE c.ward_id = aw.id
       AND c.status IN ('submitted', 'under_review', 'reopened')) AS pending,
      (SELECT count(*) FROM scoped_complaints c WHERE c.ward_id = aw.id
       AND c.status = 'in_progress') AS in_progress,
      (SELECT count(*) FROM scoped_complaints c WHERE c.ward_id = aw.id
       AND c.status = 'resolved') AS resolved,
      (SELECT count(*) FROM scoped_tasks t
       JOIN scoped_complaints c ON c.id = t.complaint_id
       WHERE c.ward_id = aw.id AND t.task_status IN ('assigned', 'in_progress')) AS assigned_tasks,
      (SELECT count(*) FROM scoped_tasks t
       JOIN scoped_complaints c ON c.id = t.complaint_id
       WHERE c.ward_id = aw.id AND t.task_status = 'completed') AS completed_tasks,
      (SELECT coalesce(sum(CASE r.quantity_unit
        WHEN 'kg' THEN r.waste_quantity
        WHEN 'tonne' THEN r.waste_quantity * 1000
        ELSE 0 END), 0)
       FROM scoped_records r
       JOIN scoped_complaints c ON c.id = r.complaint_id
       WHERE c.ward_id = aw.id) AS collected_kg,
      aw.center_lat, aw.center_lng, aw.boundary_geojson
    FROM assigned_wards aw
  ),
  worker_rows AS (
    SELECT w.id AS worker_id,
      coalesce(p.full_name, w.employee_number) AS worker,
      count(t.id) AS assigned,
      count(t.id) FILTER (WHERE t.task_status = 'completed') AS completed,
      coalesce(sum(CASE r.quantity_unit
        WHEN 'kg' THEN r.waste_quantity
        WHEN 'tonne' THEN r.waste_quantity * 1000
        ELSE 0 END), 0) AS collected_kg
    FROM public.workers w
    JOIN public.profiles p ON p.id = w.profile_id
    JOIN assigned_wards aw ON aw.id = w.ward_id
    LEFT JOIN scoped_tasks t ON t.worker_id = w.id
    LEFT JOIN scoped_records r ON r.task_id = t.id
    WHERE p.role = 'worker' AND p.account_status = 'active'
    GROUP BY w.id, p.full_name, w.employee_number
  ),
  monthly_rows AS (
    SELECT date_trunc('month', month_start)::date AS month,
      (SELECT count(*) FROM scoped_complaints c
       WHERE date_trunc('month', c.created_at) = month_start) AS complaints,
      (SELECT count(*) FROM scoped_complaints c
       WHERE c.status = 'resolved'
         AND date_trunc('month', c.created_at) = month_start) AS resolved,
      (SELECT count(*) FROM scoped_records r
       WHERE date_trunc('month', r.created_at) = month_start) AS collections
    FROM generate_series(
      date_trunc('month', from_date::timestamptz),
      date_trunc('month', to_date::timestamptz),
      interval '1 month'
    ) AS month_start
  )
  SELECT jsonb_build_object(
    'from_date', from_date,
    'to_date', to_date,
    'summary', (SELECT to_jsonb(summary) FROM summary),
    'assigned_wards', coalesce((SELECT jsonb_agg(to_jsonb(wr) ORDER BY ward_number) FROM ward_rows wr), '[]'::jsonb),
    'monthly_trends', coalesce((SELECT jsonb_agg(to_jsonb(mr) ORDER BY month) FROM monthly_rows mr), '[]'::jsonb),
    'worker_performance', coalesce((SELECT jsonb_agg(to_jsonb(wr) ORDER BY assigned DESC) FROM worker_rows wr), '[]'::jsonb),
    'complaint_points', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', point.id, 'complaint_number', point.complaint_number,
        'latitude', point.latitude, 'longitude', point.longitude,
        'status', point.status, 'title', point.title, 'ward', point.ward
      ) ORDER BY point.created_at DESC)
      FROM (
        SELECT c.id, c.complaint_number, c.latitude, c.longitude,
          c.status, c.title, c.created_at,
          aw.ward_number || ' · ' || aw.ward_name AS ward
        FROM scoped_complaints c
        JOIN assigned_wards aw ON aw.id = c.ward_id
        WHERE c.latitude IS NOT NULL AND c.longitude IS NOT NULL
        ORDER BY c.created_at DESC
        LIMIT 2000
      ) point
    ), '[]'::jsonb),
    'recent_activities', coalesce((
      SELECT jsonb_agg(to_jsonb(log) ORDER BY created_at DESC)
      FROM (
        SELECT log.id, log.actor_id, log.action, log.entity_type, log.entity_id,
          log.metadata, log.created_at
        FROM public.activity_logs log
        WHERE public.pwm_ward_admin_can_view_activity(
          log.actor_id, log.entity_type, log.entity_id, log.metadata
        )
        ORDER BY log.created_at DESC
        LIMIT 25
      ) log
    ), '[]'::jsonb),
    'recent_notifications', coalesce((
      SELECT jsonb_agg(to_jsonb(n) ORDER BY created_at DESC)
      FROM (
        SELECT id, title, message, notification_type, is_read, created_at
        FROM public.notifications
        WHERE user_id = auth.uid()
        ORDER BY created_at DESC
        LIMIT 25
      ) n
    ), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_get_ward_admin_dashboard(date, date)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_get_ward_admin_dashboard(date, date)
  TO authenticated;

-- A worker becomes selectable again after all active tasks are completed or
-- cancelled, unless an administrator explicitly left the worker on leave.
CREATE OR REPLACE FUNCTION public.pwm_restore_worker_availability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.task_status IN ('completed', 'cancelled')
    AND OLD.task_status IS DISTINCT FROM NEW.task_status THEN
    UPDATE public.workers AS w
    SET availability_status = 'available'
    FROM public.profiles AS p
    WHERE w.id = NEW.worker_id
      AND p.id = w.profile_id
      AND p.role = 'worker'
      AND p.account_status = 'active'
      AND w.availability_status = 'unavailable'
      AND NOT EXISTS (
        SELECT 1
        FROM public.collection_tasks AS active_task
        WHERE active_task.worker_id = w.id
          AND active_task.task_status IN ('assigned', 'in_progress')
      );
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS pwm_restore_worker_availability
  ON public.collection_tasks;
CREATE TRIGGER pwm_restore_worker_availability
AFTER UPDATE OF task_status ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_restore_worker_availability();

REVOKE ALL ON FUNCTION public.pwm_restore_worker_availability()
  FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
