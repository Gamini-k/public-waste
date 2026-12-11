BEGIN;

ALTER TABLE public.complaints
  DROP CONSTRAINT IF EXISTS complaints_status_check,
  ADD CONSTRAINT complaints_status_check
    CHECK (status IN (
      'submitted', 'verified', 'assigned', 'in_progress',
      'resolved', 'rejected', 'cancelled'
    ));

ALTER TABLE public.complaint_status_history
  DROP CONSTRAINT IF EXISTS complaint_status_history_old_status_check,
  ADD CONSTRAINT complaint_status_history_old_status_check
    CHECK (old_status IS NULL OR old_status IN (
      'submitted', 'verified', 'assigned', 'in_progress',
      'resolved', 'rejected', 'cancelled'
    )),
  DROP CONSTRAINT IF EXISTS complaint_status_history_new_status_check,
  ADD CONSTRAINT complaint_status_history_new_status_check
    CHECK (new_status IN (
      'submitted', 'verified', 'assigned', 'in_progress',
      'resolved', 'rejected', 'cancelled'
    ));

CREATE TABLE public.collection_assignment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL
    REFERENCES public.collection_tasks (id) ON DELETE RESTRICT,
  complaint_id uuid NOT NULL
    REFERENCES public.complaints (id) ON DELETE RESTRICT,
  worker_id uuid NOT NULL
    REFERENCES public.workers (id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN (
    'assigned', 'started', 'completed', 'cancelled'
  )),
  change_reason text CHECK (
    change_reason IS NULL OR char_length(btrim(change_reason)) <= 1000
  ),
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX collection_assignment_history_complaint_changed_idx
  ON public.collection_assignment_history (complaint_id, changed_at DESC);
CREATE INDEX collection_assignment_history_worker_changed_idx
  ON public.collection_assignment_history (worker_id, changed_at DESC);

INSERT INTO public.collection_assignment_history (
  task_id, complaint_id, worker_id, actor_id, action, changed_at
)
SELECT id, complaint_id, worker_id, assigned_by, 'assigned', assigned_at
FROM public.collection_tasks;

INSERT INTO public.collection_assignment_history (
  task_id, complaint_id, worker_id, action, changed_at
)
SELECT id, complaint_id, worker_id, 'started', started_at
FROM public.collection_tasks
WHERE started_at IS NOT NULL;

INSERT INTO public.collection_assignment_history (
  task_id, complaint_id, worker_id, action, changed_at
)
SELECT id, complaint_id, worker_id, 'completed', completed_at
FROM public.collection_tasks
WHERE task_status = 'completed' AND completed_at IS NOT NULL;

INSERT INTO public.collection_assignment_history (
  task_id, complaint_id, worker_id, action, changed_at
)
SELECT id, complaint_id, worker_id, 'cancelled', updated_at
FROM public.collection_tasks
WHERE task_status = 'cancelled';

REVOKE ALL ON public.collection_assignment_history FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.collection_assignment_history TO authenticated;
ALTER TABLE public.collection_assignment_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY collection_assignment_history_read_authorized
ON public.collection_assignment_history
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

CREATE OR REPLACE FUNCTION public.pwm_validate_complaint_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'submitted' THEN
      RAISE EXCEPTION 'New complaints must start in submitted status';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT (
    (OLD.status = 'submitted' AND NEW.status IN ('verified', 'rejected'))
    OR (OLD.status = 'verified' AND NEW.status IN ('assigned', 'rejected'))
    OR (OLD.status IN ('assigned', 'in_progress') AND NEW.status = 'verified')
    OR (OLD.status = 'assigned' AND NEW.status = 'in_progress')
    OR (OLD.status = 'in_progress' AND NEW.status = 'resolved')
  ) THEN
    RAISE EXCEPTION 'Invalid complaint status transition: % to %', OLD.status, NEW.status;
  END IF;

  IF NEW.status = 'assigned' AND NOT EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    WHERE t.complaint_id = NEW.id
      AND t.task_status = 'assigned'
  ) THEN
    RAISE EXCEPTION 'An assigned complaint must have an assigned collection task';
  END IF;

  IF NEW.status = 'in_progress' AND NOT EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    WHERE t.complaint_id = NEW.id
      AND t.task_status = 'in_progress'
  ) THEN
    RAISE EXCEPTION 'An in-progress complaint must have an in-progress collection task';
  END IF;

  IF NEW.status = 'resolved' AND NOT EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    JOIN public.collection_records AS r ON r.task_id = t.id
    WHERE t.complaint_id = NEW.id
      AND t.task_status = 'completed'
      AND r.after_image_path IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'A complaint can be resolved only after a task has verified completion evidence';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.pwm_log_complaint_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  workflow_reason text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  workflow_reason := NULLIF(
    pg_catalog.current_setting('pwm.workflow_reason', true),
    ''
  );

  INSERT INTO public.complaint_status_history (
    complaint_id,
    old_status,
    new_status,
    changed_by,
    change_reason
  )
  VALUES (
    NEW.id,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
    NEW.status,
    auth.uid(),
    CASE
      WHEN NEW.status = 'rejected' THEN NEW.rejection_reason
      ELSE workflow_reason
    END
  );

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.pwm_sync_complaint_from_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.complaints
    SET status = 'assigned'
    WHERE id = NEW.complaint_id
      AND status = 'verified';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Only verified complaints can be assigned';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.task_status IS NOT DISTINCT FROM OLD.task_status THEN
    RETURN NEW;
  END IF;

  IF NEW.task_status = 'in_progress' THEN
    UPDATE public.complaints
    SET status = 'in_progress'
    WHERE id = NEW.complaint_id
      AND status = 'assigned';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The complaint could not be moved to in-progress';
    END IF;
  ELSIF NEW.task_status = 'cancelled' THEN
    UPDATE public.complaints
    SET status = 'verified'
    WHERE id = NEW.complaint_id
      AND status IN ('assigned', 'in_progress');
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The complaint could not be returned to verified status';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.pwm_log_collection_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  logged_action text;
  workflow_reason text;
BEGIN
  workflow_reason := NULLIF(
    pg_catalog.current_setting('pwm.workflow_reason', true),
    ''
  );

  IF TG_OP = 'INSERT' THEN
    logged_action := 'assigned';
  ELSE
    IF NEW.task_status IS NOT DISTINCT FROM OLD.task_status THEN
      RETURN NEW;
    END IF;
    logged_action := CASE NEW.task_status
      WHEN 'in_progress' THEN 'started'
      ELSE NEW.task_status
    END;
  END IF;

  INSERT INTO public.collection_assignment_history (
    task_id, complaint_id, worker_id, actor_id, action, change_reason
  )
  VALUES (
    NEW.id, NEW.complaint_id, NEW.worker_id, auth.uid(),
    logged_action, workflow_reason
  );

  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_collection_tasks_log_assignment_insert
AFTER INSERT ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_log_collection_assignment();

CREATE TRIGGER pwm_collection_tasks_log_assignment_update
AFTER UPDATE OF task_status ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_log_collection_assignment();

CREATE OR REPLACE FUNCTION public.pwm_notify_complaint_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  notification_title text;
  notification_message text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  CASE NEW.status
    WHEN 'verified' THEN
      notification_title := 'Complaint verified';
      notification_message := 'Your complaint ' || NEW.complaint_number
        || ' has been verified and is awaiting assignment.';
    WHEN 'assigned' THEN
      notification_title := 'Collection team assigned';
      notification_message := 'A collection team has been assigned to complaint '
        || NEW.complaint_number || '.';
    WHEN 'in_progress' THEN
      notification_title := 'Collection in progress';
      notification_message := 'Work has started on complaint '
        || NEW.complaint_number || '.';
    WHEN 'resolved' THEN
      notification_title := 'Complaint resolved';
      notification_message := 'Collection for complaint ' || NEW.complaint_number
        || ' has been completed and verified.';
    WHEN 'rejected' THEN
      notification_title := 'Complaint update';
      notification_message := 'Complaint ' || NEW.complaint_number
        || ' was rejected. Reason: ' || NEW.rejection_reason;
    ELSE
      notification_title := 'Complaint update';
      notification_message := 'The assignment for complaint '
        || NEW.complaint_number || ' changed. It is awaiting reassignment.';
  END CASE;

  INSERT INTO public.notifications (user_id, title, message, notification_type)
  VALUES (
    NEW.citizen_id,
    notification_title,
    notification_message,
    'complaint_update'
  );

  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_complaints_notify_status_change
AFTER UPDATE OF status ON public.complaints
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.pwm_notify_complaint_status();

REVOKE ALL ON FUNCTION public.pwm_log_collection_assignment()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_notify_complaint_status()
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION pwm_private.can_upload_worker_evidence(object_name text)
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
      AND t.task_status = 'in_progress'
  );
END;
$function$;

CREATE FUNCTION public.pwm_admin_review_complaint(
  target_complaint_id uuid,
  approve boolean,
  review_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  current_status text;
  rejection_detail text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required for complaint review';
  END IF;

  IF approve IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Choose whether to verify or reject the complaint';
  END IF;

  IF review_reason IS NOT NULL AND char_length(btrim(review_reason)) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'The review note must be 1000 characters or fewer';
  END IF;

  IF NOT approve THEN
    rejection_detail := NULLIF(btrim(review_reason), '');
    IF rejection_detail IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = '22023',
        MESSAGE = 'A rejection reason is required';
    END IF;
  END IF;

  SELECT status
  INTO current_status
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Complaint not found';
  END IF;

  IF current_status NOT IN ('submitted', 'verified') THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only submitted or verified complaints can be reviewed';
  END IF;

  IF approve AND current_status = 'submitted' THEN
    PERFORM pg_catalog.set_config(
      'pwm.workflow_reason',
      COALESCE(NULLIF(btrim(review_reason), ''), 'Verified by an administrator.'),
      true
    );
    UPDATE public.complaints
    SET status = 'verified', rejection_reason = NULL
    WHERE id = target_complaint_id;
    PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);
    INSERT INTO public.activity_logs (
      actor_id, action, entity_type, entity_id, metadata
    )
    VALUES (
      auth.uid(), 'complaint_verified', 'complaint', target_complaint_id,
      pg_catalog.jsonb_build_object('review_reason', NULLIF(btrim(review_reason), ''))
    );
  ELSIF NOT approve THEN
    PERFORM pg_catalog.set_config('pwm.workflow_reason', rejection_detail, true);
    UPDATE public.complaints
    SET status = 'rejected', rejection_reason = rejection_detail
    WHERE id = target_complaint_id;
    PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);
    INSERT INTO public.activity_logs (
      actor_id, action, entity_type, entity_id, metadata
    )
    VALUES (
      auth.uid(), 'complaint_rejected', 'complaint', target_complaint_id,
      pg_catalog.jsonb_build_object('rejection_reason', rejection_detail)
    );
  ELSE
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'This complaint has already been verified';
  END IF;
END;
$function$;

CREATE FUNCTION public.pwm_admin_assign_complaint(
  target_complaint_id uuid,
  target_worker_id uuid,
  assignment_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  complaint_status text;
  worker_profile_id uuid;
  worker_availability text;
  created_task_id uuid;
  reason text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required to assign a worker';
  END IF;

  IF target_worker_id IS NULL
    OR (assignment_reason IS NOT NULL
      AND char_length(btrim(assignment_reason)) > 1000) THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Invalid worker assignment values';
  END IF;

  SELECT status
  INTO complaint_status
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Complaint not found';
  END IF;

  IF complaint_status <> 'verified' THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only verified complaints can be assigned';
  END IF;

  SELECT w.profile_id, w.availability_status
  INTO worker_profile_id, worker_availability
  FROM public.workers AS w
  JOIN public.profiles AS p ON p.id = w.profile_id
  WHERE w.id = target_worker_id
    AND p.role = 'worker'
    AND p.account_status = 'active'
  FOR UPDATE OF w;

  IF NOT FOUND OR worker_availability <> 'available' THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Choose an active, available worker';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    WHERE t.worker_id = target_worker_id
      AND t.task_status IN ('assigned', 'in_progress')
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'This worker already has an active collection task';
  END IF;

  reason := NULLIF(btrim(assignment_reason), '');
  PERFORM pg_catalog.set_config(
    'pwm.workflow_reason',
    COALESCE(reason, 'Assigned by an administrator.'),
    true
  );

  UPDATE public.workers
  SET availability_status = 'unavailable'
  WHERE id = target_worker_id;

  INSERT INTO public.collection_tasks (complaint_id, worker_id, assigned_by)
  VALUES (target_complaint_id, target_worker_id, auth.uid())
  RETURNING id INTO created_task_id;

  PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);

  INSERT INTO public.notifications (user_id, title, message, notification_type)
  SELECT
    worker_profile_id,
    'New collection task',
    'Complaint ' || c.complaint_number || ' is assigned to you.',
    'task_assignment'
  FROM public.complaints AS c
  WHERE c.id = target_complaint_id;

  INSERT INTO public.activity_logs (
    actor_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    auth.uid(), 'collection_task_assigned', 'collection_task', created_task_id,
    pg_catalog.jsonb_build_object(
      'complaint_id', target_complaint_id,
      'worker_id', target_worker_id,
      'assignment_reason', reason
    )
  );

  RETURN created_task_id;
END;
$function$;

CREATE FUNCTION public.pwm_admin_cancel_assignment(
  target_task_id uuid,
  cancellation_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  target_complaint_id uuid;
  target_worker_id uuid;
  current_status text;
  reason text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required to cancel an assignment';
  END IF;

  reason := NULLIF(btrim(cancellation_reason), '');
  IF reason IS NULL OR char_length(reason) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'A cancellation reason of 1 to 1000 characters is required';
  END IF;

  SELECT complaint_id
  INTO target_complaint_id
  FROM public.collection_tasks
  WHERE id = target_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Collection task not found';
  END IF;

  PERFORM 1
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  SELECT worker_id, task_status
  INTO target_worker_id, current_status
  FROM public.collection_tasks
  WHERE id = target_task_id
  FOR UPDATE;

  IF current_status IS NULL OR current_status NOT IN ('assigned', 'in_progress') THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only an active assignment can be cancelled';
  END IF;

  PERFORM pg_catalog.set_config('pwm.workflow_reason', reason, true);
  UPDATE public.collection_tasks
  SET task_status = 'cancelled'
  WHERE id = target_task_id;
  PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);

  UPDATE public.workers
  SET availability_status = CASE
    WHEN EXISTS (
      SELECT 1
      FROM public.collection_tasks AS t
      WHERE t.worker_id = target_worker_id
        AND t.task_status IN ('assigned', 'in_progress')
    ) THEN 'unavailable'
    ELSE 'available'
  END
  WHERE id = target_worker_id
    AND availability_status <> 'on_leave';

  INSERT INTO public.notifications (user_id, title, message, notification_type)
  SELECT
    w.profile_id,
    'Collection assignment cancelled',
    'An administrator cancelled your assignment. Reason: ' || reason,
    'task_assignment'
  FROM public.workers AS w
  WHERE w.id = target_worker_id;

  INSERT INTO public.activity_logs (
    actor_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    auth.uid(), 'collection_task_cancelled', 'collection_task', target_task_id,
    pg_catalog.jsonb_build_object(
      'complaint_id', target_complaint_id,
      'worker_id', target_worker_id,
      'reason', reason
    )
  );
END;
$function$;

CREATE FUNCTION public.pwm_admin_set_complaint_priority(
  target_complaint_id uuid,
  target_priority text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  previous_priority text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required to change complaint priority';
  END IF;

  IF target_priority IS NULL
    OR target_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Choose a valid complaint priority';
  END IF;

  SELECT priority
  INTO previous_priority
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Complaint not found';
  END IF;

  IF previous_priority = target_priority THEN
    RETURN;
  END IF;

  UPDATE public.complaints
  SET priority = target_priority
  WHERE id = target_complaint_id;

  INSERT INTO public.activity_logs (
    actor_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    auth.uid(), 'complaint_priority_changed', 'complaint', target_complaint_id,
    pg_catalog.jsonb_build_object(
      'previous_priority', previous_priority,
      'new_priority', target_priority
    )
  );
END;
$function$;

CREATE FUNCTION public.pwm_worker_start_task(target_task_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  target_complaint_id uuid;
  task_worker_profile_id uuid;
  current_status text;
BEGIN
  IF NOT public.pwm_is_active_worker() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active worker account is required to start a task';
  END IF;

  SELECT complaint_id
  INTO target_complaint_id
  FROM public.collection_tasks
  WHERE id = target_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Collection task not found';
  END IF;

  PERFORM 1
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  SELECT w.profile_id, t.task_status
  INTO task_worker_profile_id, current_status
  FROM public.collection_tasks AS t
  JOIN public.workers AS w ON w.id = t.worker_id
  WHERE t.id = target_task_id
  FOR UPDATE OF t;

  IF NOT FOUND OR task_worker_profile_id <> auth.uid() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'This collection task is not assigned to you';
  END IF;

  IF current_status <> 'assigned' THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only an assigned task can be started';
  END IF;

  PERFORM pg_catalog.set_config(
    'pwm.workflow_reason',
    'Collection started by the assigned worker.',
    true
  );
  UPDATE public.collection_tasks
  SET task_status = 'in_progress'
  WHERE id = target_task_id;
  PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);
END;
$function$;

CREATE FUNCTION public.pwm_worker_complete_task(
  target_task_id uuid,
  target_waste_quantity numeric,
  target_quantity_unit text,
  target_collection_remarks text,
  target_before_image_path text,
  target_after_image_path text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  target_complaint_id uuid;
  task_worker_profile_id uuid;
  current_status text;
  after_path_pattern text;
  before_path_pattern text;
BEGIN
  IF NOT public.pwm_is_active_worker() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active worker account is required to complete a task';
  END IF;

  IF target_waste_quantity IS NULL OR target_waste_quantity <= 0
    OR target_quantity_unit IS NULL
    OR target_quantity_unit NOT IN ('kg', 'tonne', 'bag', 'm3')
    OR target_after_image_path IS NULL
    OR (target_collection_remarks IS NOT NULL
      AND char_length(target_collection_remarks) > 2000) THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Provide a positive quantity, valid unit, and completion evidence';
  END IF;

  SELECT complaint_id
  INTO target_complaint_id
  FROM public.collection_tasks
  WHERE id = target_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Collection task not found';
  END IF;

  PERFORM 1
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  SELECT w.profile_id, t.task_status
  INTO task_worker_profile_id, current_status
  FROM public.collection_tasks AS t
  JOIN public.workers AS w ON w.id = t.worker_id
  WHERE t.id = target_task_id
  FOR UPDATE OF t;

  IF NOT FOUND OR task_worker_profile_id <> auth.uid() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'This collection task is not assigned to you';
  END IF;

  IF current_status <> 'in_progress' THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only an in-progress task can be completed';
  END IF;

  after_path_pattern := '^workers/' || auth.uid()::text || '/'
    || target_task_id::text || '/[A-Za-z0-9][A-Za-z0-9._-]{0,255}$';
  IF target_after_image_path !~ after_path_pattern THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Completion evidence must use this task’s private evidence path';
  END IF;

  IF target_before_image_path IS NOT NULL THEN
    before_path_pattern := '^workers/' || auth.uid()::text || '/'
      || target_task_id::text || '/[A-Za-z0-9][A-Za-z0-9._-]{0,255}$';
    IF target_before_image_path !~ before_path_pattern
      OR target_before_image_path = target_after_image_path THEN
      RAISE EXCEPTION USING ERRCODE = '22023',
        MESSAGE = 'Before evidence must use a distinct private evidence path for this task';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects AS o
    WHERE o.bucket_id = 'pwm-complaint-evidence'
      AND o.name = target_after_image_path
  ) OR (
    target_before_image_path IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM storage.objects AS o
      WHERE o.bucket_id = 'pwm-complaint-evidence'
        AND o.name = target_before_image_path
    )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503',
      MESSAGE = 'Upload the required private evidence before submitting completion';
  END IF;

  INSERT INTO public.collection_records (
    task_id, waste_quantity, quantity_unit, collection_remarks,
    before_image_path, after_image_path
  )
  VALUES (
    target_task_id, target_waste_quantity, target_quantity_unit,
    NULLIF(btrim(target_collection_remarks), ''),
    target_before_image_path, target_after_image_path
  );

  PERFORM pg_catalog.set_config(
    'pwm.workflow_reason',
    'Collection and completion evidence submitted by the assigned worker.',
    true
  );
  UPDATE public.collection_tasks
  SET task_status = 'completed'
  WHERE id = target_task_id;
  PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);

  INSERT INTO public.notifications (user_id, title, message, notification_type)
  SELECT
    c.citizen_id,
    'Collection awaiting verification',
    'The collection team has submitted completion evidence for complaint '
      || c.complaint_number || '. An administrator will verify the result.',
    'complaint_update'
  FROM public.complaints AS c
  WHERE c.id = target_complaint_id;
END;
$function$;

CREATE FUNCTION public.pwm_admin_resolve_complaint(
  target_complaint_id uuid,
  resolution_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  current_status text;
  completed_task_id uuid;
  completed_worker_id uuid;
  completed_worker_profile_id uuid;
  after_path text;
  reason text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required to verify completion';
  END IF;

  reason := NULLIF(btrim(resolution_reason), '');
  IF reason IS NULL OR char_length(reason) > 1000 THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'A resolution note of 1 to 1000 characters is required';
  END IF;

  SELECT status
  INTO current_status
  FROM public.complaints
  WHERE id = target_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Complaint not found';
  END IF;

  IF current_status <> 'in_progress' THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only an in-progress complaint can be resolved';
  END IF;

  SELECT t.id, t.worker_id, w.profile_id, r.after_image_path
  INTO completed_task_id, completed_worker_id, completed_worker_profile_id, after_path
  FROM public.collection_tasks AS t
  JOIN public.collection_records AS r ON r.task_id = t.id
  JOIN public.workers AS w ON w.id = t.worker_id
  WHERE t.complaint_id = target_complaint_id
    AND t.task_status = 'completed'
  ORDER BY t.completed_at DESC
  LIMIT 1
  FOR UPDATE OF t;

  IF NOT FOUND OR after_path IS NULL
    OR after_path !~ (
      '^workers/' || completed_worker_profile_id::text || '/'
      || completed_task_id::text || '/[A-Za-z0-9][A-Za-z0-9._-]{0,255}$'
    )
    OR NOT EXISTS (
    SELECT 1
    FROM storage.objects AS o
    WHERE o.bucket_id = 'pwm-complaint-evidence'
      AND o.name = after_path
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'A completed task with stored after-collection evidence is required';
  END IF;

  PERFORM pg_catalog.set_config('pwm.workflow_reason', reason, true);
  UPDATE public.complaints
  SET status = 'resolved'
  WHERE id = target_complaint_id;
  PERFORM pg_catalog.set_config('pwm.workflow_reason', '', true);

  UPDATE public.workers
  SET availability_status = CASE
    WHEN EXISTS (
      SELECT 1
      FROM public.collection_tasks AS t
      WHERE t.worker_id = completed_worker_id
        AND t.task_status IN ('assigned', 'in_progress')
    ) THEN 'unavailable'
    ELSE 'available'
  END
  WHERE id = completed_worker_id
    AND availability_status <> 'on_leave';

  INSERT INTO public.activity_logs (
    actor_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    auth.uid(), 'complaint_resolved', 'complaint', target_complaint_id,
    pg_catalog.jsonb_build_object(
      'task_id', completed_task_id,
      'worker_id', completed_worker_id,
      'resolution_reason', reason
    )
  );
END;
$function$;

CREATE FUNCTION public.pwm_admin_provision_worker(
  target_profile_id uuid,
  target_employee_number text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  profile_role text;
  profile_status text;
  created_worker_id uuid;
  employee_number_value text;
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'An active administrator is required to provision a worker';
  END IF;

  employee_number_value := NULLIF(btrim(target_employee_number), '');
  IF employee_number_value IS NULL
    OR char_length(employee_number_value) > 64 THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Employee number must contain 1 to 64 characters';
  END IF;

  SELECT role, account_status
  INTO profile_role, profile_status
  FROM public.profiles
  WHERE id = target_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Worker profile not found';
  END IF;

  IF profile_role NOT IN ('citizen', 'worker')
    OR profile_status <> 'active' THEN
    RAISE EXCEPTION USING ERRCODE = '55000',
      MESSAGE = 'Only active citizen or worker profiles can be provisioned';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.workers WHERE profile_id = target_profile_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505',
      MESSAGE = 'This profile already has a worker record';
  END IF;

  PERFORM public.pwm_admin_set_profile_access(
    target_profile_id,
    'worker',
    'active'
  );

  INSERT INTO public.workers (profile_id, employee_number)
  VALUES (target_profile_id, employee_number_value)
  RETURNING id INTO created_worker_id;

  INSERT INTO public.activity_logs (
    actor_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    auth.uid(), 'worker_provisioned', 'worker', created_worker_id,
    pg_catalog.jsonb_build_object(
      'profile_id', target_profile_id,
      'employee_number', employee_number_value
    )
  );

  INSERT INTO public.notifications (user_id, title, message, notification_type)
  VALUES (
    target_profile_id,
    'Worker access enabled',
    'Your account has been authorized for the field worker portal.',
    'task_assignment'
  );

  RETURN created_worker_id;
END;
$function$;

REVOKE UPDATE (priority, status, rejection_reason)
  ON public.complaints FROM PUBLIC, anon, authenticated;
REVOKE INSERT
  ON public.collection_tasks FROM PUBLIC, anon, authenticated;
REVOKE INSERT (complaint_id, worker_id, assigned_by)
  ON public.collection_tasks FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (task_status)
  ON public.collection_tasks FROM PUBLIC, anon, authenticated;
REVOKE INSERT
  ON public.collection_records FROM PUBLIC, anon, authenticated;
REVOKE INSERT (
  task_id, waste_quantity, quantity_unit, collection_remarks,
  before_image_path, after_image_path
)
  ON public.collection_records FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.pwm_admin_review_complaint(uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_admin_assign_complaint(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_admin_cancel_assignment(uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_admin_set_complaint_priority(uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_worker_start_task(uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_worker_complete_task(
  uuid, numeric, text, text, text, text
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_admin_resolve_complaint(uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_admin_provision_worker(uuid, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.pwm_admin_review_complaint(uuid, boolean, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_admin_assign_complaint(uuid, uuid, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_admin_cancel_assignment(uuid, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_admin_set_complaint_priority(uuid, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_worker_start_task(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_worker_complete_task(
  uuid, numeric, text, text, text, text
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_admin_resolve_complaint(uuid, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_admin_provision_worker(uuid, text)
  TO authenticated;

COMMIT;
