BEGIN;

CREATE SEQUENCE public.pwm_complaint_number_seq;

CREATE TABLE public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_number text NOT NULL UNIQUE DEFAULT (
    'CMP-'
    || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD')
    || '-'
    || lpad(nextval('public.pwm_complaint_number_seq')::text, 8, '0')
  ) CHECK (complaint_number ~ '^CMP-[0-9]{8}-[0-9]{8,}$'),
  citizen_id uuid NOT NULL
    REFERENCES public.profiles (id) ON DELETE RESTRICT,
  category_id uuid NOT NULL
    REFERENCES public.waste_categories (id) ON DELETE RESTRICT,
  ward_id uuid NOT NULL
    REFERENCES public.wards (id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  description text NOT NULL CHECK (
    char_length(btrim(description)) BETWEEN 10 AND 5000
  ),
  latitude double precision,
  longitude double precision,
  address text CHECK (address IS NULL OR char_length(btrim(address)) <= 500),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN (
      'submitted', 'assigned', 'in_progress', 'resolved', 'rejected', 'cancelled'
    )),
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT complaints_coordinates_pair_check
    CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT complaints_latitude_range_check
    CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT complaints_longitude_range_check
    CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT complaints_rejection_reason_check
    CHECK (
      (
        status = 'rejected'
        AND NULLIF(btrim(rejection_reason), '') IS NOT NULL
        AND char_length(btrim(rejection_reason)) <= 1000
      )
      OR (status <> 'rejected' AND rejection_reason IS NULL)
    )
);

REVOKE ALL ON SEQUENCE public.pwm_complaint_number_seq FROM anon, authenticated;
GRANT USAGE ON SEQUENCE public.pwm_complaint_number_seq TO authenticated;

CREATE INDEX complaints_citizen_created_idx
  ON public.complaints (citizen_id, created_at DESC);
CREATE INDEX complaints_ward_status_created_idx
  ON public.complaints (ward_id, status, created_at DESC);
CREATE INDEX complaints_category_status_idx
  ON public.complaints (category_id, status);
CREATE INDEX complaints_status_created_idx
  ON public.complaints (status, created_at DESC);

CREATE TABLE public.complaint_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL
    REFERENCES public.complaints (id) ON DELETE RESTRICT,
  old_status text CHECK (
    old_status IS NULL OR old_status IN (
      'submitted', 'assigned', 'in_progress', 'resolved', 'rejected', 'cancelled'
    )
  ),
  new_status text NOT NULL CHECK (new_status IN (
    'submitted', 'assigned', 'in_progress', 'resolved', 'rejected', 'cancelled'
  )),
  changed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  change_reason text CHECK (
    change_reason IS NULL OR char_length(btrim(change_reason)) <= 1000
  ),
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX complaint_status_history_complaint_changed_idx
  ON public.complaint_status_history (complaint_id, changed_at DESC);
CREATE INDEX complaint_status_history_actor_changed_idx
  ON public.complaint_status_history (changed_by, changed_at DESC);

CREATE TABLE public.complaint_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL
    REFERENCES public.complaints (id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE CHECK (
    char_length(btrim(storage_path)) BETWEEN 1 AND 1024
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX complaint_images_complaint_created_idx
  ON public.complaint_images (complaint_id, created_at);

CREATE TABLE public.workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE
    REFERENCES public.profiles (id) ON DELETE RESTRICT,
  employee_number text NOT NULL CHECK (
    char_length(btrim(employee_number)) BETWEEN 1 AND 64
  ),
  availability_status text NOT NULL DEFAULT 'available'
    CHECK (availability_status IN ('available', 'unavailable', 'on_leave')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX workers_availability_status_idx
  ON public.workers (availability_status);
CREATE UNIQUE INDEX workers_employee_number_lower_unique
  ON public.workers (lower(btrim(employee_number)));

CREATE TRIGGER pwm_workers_set_updated_at
BEFORE UPDATE ON public.workers
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE TABLE public.collection_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL
    REFERENCES public.complaints (id) ON DELETE RESTRICT,
  worker_id uuid NOT NULL
    REFERENCES public.workers (id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL
    REFERENCES public.profiles (id) ON DELETE RESTRICT,
  task_status text NOT NULL DEFAULT 'assigned'
    CHECK (task_status IN ('assigned', 'in_progress', 'completed', 'cancelled')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT collection_tasks_timestamps_order_check
    CHECK (
      (started_at IS NULL OR started_at >= assigned_at)
      AND (completed_at IS NULL OR completed_at >= started_at)
    ),
  CONSTRAINT collection_tasks_status_timestamps_check
    CHECK (
      (task_status = 'assigned' AND started_at IS NULL AND completed_at IS NULL)
      OR (
        task_status = 'in_progress'
        AND started_at IS NOT NULL
        AND completed_at IS NULL
      )
      OR (
        task_status = 'completed'
        AND started_at IS NOT NULL
        AND completed_at IS NOT NULL
      )
      OR (task_status = 'cancelled' AND completed_at IS NULL)
    )
);

CREATE UNIQUE INDEX collection_tasks_one_active_per_complaint_idx
  ON public.collection_tasks (complaint_id)
  WHERE task_status IN ('assigned', 'in_progress');
CREATE INDEX collection_tasks_worker_status_assigned_idx
  ON public.collection_tasks (worker_id, task_status, assigned_at DESC);
CREATE INDEX collection_tasks_complaint_assigned_idx
  ON public.collection_tasks (complaint_id, assigned_at DESC);

CREATE TRIGGER pwm_collection_tasks_set_updated_at
BEFORE UPDATE ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE TABLE public.collection_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL UNIQUE
    REFERENCES public.collection_tasks (id) ON DELETE RESTRICT,
  waste_quantity numeric(12, 3) NOT NULL CHECK (waste_quantity > 0),
  quantity_unit text NOT NULL CHECK (
    quantity_unit IN ('kg', 'tonne', 'bag', 'm3')
  ),
  collection_remarks text CHECK (
    collection_remarks IS NULL OR char_length(collection_remarks) <= 2000
  ),
  before_image_path text CHECK (
    before_image_path IS NULL OR char_length(btrim(before_image_path)) <= 1024
  ),
  after_image_path text CHECK (
    after_image_path IS NULL OR char_length(btrim(after_image_path)) <= 1024
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX collection_records_created_idx
  ON public.collection_records (created_at DESC);

CREATE FUNCTION public.pwm_is_active_worker()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.workers AS w
    JOIN public.profiles AS p ON p.id = w.profile_id
    WHERE p.id = auth.uid()
      AND p.role = 'worker'
      AND p.account_status = 'active'
  );
$function$;

CREATE FUNCTION public.pwm_is_assigned_worker(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    JOIN public.workers AS w ON w.id = t.worker_id
    JOIN public.profiles AS p ON p.id = w.profile_id
    WHERE t.id = target_task_id
      AND p.id = auth.uid()
      AND p.role = 'worker'
      AND p.account_status = 'active'
      AND t.task_status = 'in_progress'
  );
$function$;

CREATE FUNCTION public.pwm_can_access_complaint(target_complaint_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.pwm_is_active_admin()
    OR (
      public.pwm_is_active_user()
      AND EXISTS (
        SELECT 1
        FROM public.complaints AS c
        WHERE c.id = target_complaint_id
          AND (
            c.citizen_id = auth.uid()
            OR EXISTS (
              SELECT 1
              FROM public.collection_tasks AS t
              JOIN public.workers AS w ON w.id = t.worker_id
              WHERE t.complaint_id = c.id
                AND w.profile_id = auth.uid()
            )
          )
      )
    );
$function$;

CREATE FUNCTION public.pwm_can_access_collection_task(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    WHERE t.id = target_task_id
      AND public.pwm_can_access_complaint(t.complaint_id)
  );
$function$;

CREATE TRIGGER pwm_complaints_set_updated_at
BEFORE UPDATE ON public.complaints
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE FUNCTION public.pwm_validate_complaint_status()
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
    (OLD.status = 'submitted' AND NEW.status IN ('assigned', 'rejected', 'cancelled'))
    OR (
      OLD.status = 'assigned'
      AND NEW.status IN ('in_progress', 'submitted', 'rejected', 'cancelled')
    )
    OR (
      OLD.status = 'in_progress'
      AND NEW.status IN ('resolved', 'submitted', 'rejected', 'cancelled')
    )
  ) THEN
    RAISE EXCEPTION 'Invalid complaint status transition: % to %', OLD.status, NEW.status;
  END IF;

  IF NEW.status IN ('rejected', 'cancelled') AND EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    WHERE t.complaint_id = NEW.id
      AND t.task_status IN ('assigned', 'in_progress')
  ) THEN
    RAISE EXCEPTION 'Cancel the active collection task before closing this complaint';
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
    WHERE t.complaint_id = NEW.id
      AND t.task_status = 'completed'
  ) THEN
    RAISE EXCEPTION 'A complaint can be resolved only after a collection task is completed';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_complaints_validate_status
BEFORE INSERT OR UPDATE OF status ON public.complaints
FOR EACH ROW
EXECUTE FUNCTION public.pwm_validate_complaint_status();

CREATE FUNCTION public.pwm_log_complaint_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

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
    CASE WHEN NEW.status = 'rejected' THEN NEW.rejection_reason ELSE NULL END
  );

  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_complaints_log_initial_status
AFTER INSERT ON public.complaints
FOR EACH ROW
EXECUTE FUNCTION public.pwm_log_complaint_status();

CREATE TRIGGER pwm_complaints_log_status_change
AFTER UPDATE OF status ON public.complaints
FOR EACH ROW
EXECUTE FUNCTION public.pwm_log_complaint_status();

CREATE FUNCTION public.pwm_validate_collection_task()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.task_status <> 'assigned' THEN
      RAISE EXCEPTION 'New collection tasks must start in assigned status';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.task_status IS NOT DISTINCT FROM OLD.task_status THEN
    RETURN NEW;
  END IF;

  IF OLD.task_status = 'assigned' AND NEW.task_status = 'in_progress' THEN
    NEW.started_at := pg_catalog.now();
    NEW.completed_at := NULL;
  ELSIF OLD.task_status = 'in_progress' AND NEW.task_status = 'completed' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.collection_records AS r
      WHERE r.task_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Record collected waste before completing the task';
    END IF;
    NEW.completed_at := pg_catalog.now();
  ELSIF OLD.task_status IN ('assigned', 'in_progress')
    AND NEW.task_status = 'cancelled' THEN
    NEW.completed_at := NULL;
  ELSE
    RAISE EXCEPTION 'Invalid collection task status transition: % to %',
      OLD.task_status, NEW.task_status;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_collection_tasks_validate_status
BEFORE INSERT OR UPDATE OF task_status ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_validate_collection_task();

CREATE FUNCTION public.pwm_sync_complaint_from_task()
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
      AND status = 'submitted';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Only submitted complaints can be assigned';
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
  ELSIF NEW.task_status = 'completed' THEN
    UPDATE public.complaints
    SET status = 'resolved'
    WHERE id = NEW.complaint_id
      AND status = 'in_progress';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The complaint could not be resolved';
    END IF;
  ELSIF NEW.task_status = 'cancelled' THEN
    UPDATE public.complaints
    SET status = 'submitted'
    WHERE id = NEW.complaint_id
      AND status IN ('assigned', 'in_progress');
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The complaint could not be returned to submitted status';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_collection_tasks_sync_complaint_insert
AFTER INSERT ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_sync_complaint_from_task();

CREATE TRIGGER pwm_collection_tasks_sync_complaint_update
AFTER UPDATE OF task_status ON public.collection_tasks
FOR EACH ROW
EXECUTE FUNCTION public.pwm_sync_complaint_from_task();

REVOKE ALL ON FUNCTION public.pwm_is_active_worker() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pwm_is_assigned_worker(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pwm_can_access_complaint(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pwm_can_access_collection_task(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pwm_validate_complaint_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_log_complaint_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_validate_collection_task() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_sync_complaint_from_task() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_is_active_worker() TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_is_assigned_worker(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_can_access_complaint(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_can_access_collection_task(uuid) TO authenticated;

REVOKE ALL ON public.complaints, public.complaint_status_history,
  public.complaint_images, public.workers, public.collection_tasks,
  public.collection_records FROM anon, authenticated;
GRANT SELECT ON public.complaints TO authenticated;
GRANT INSERT (
  citizen_id, category_id, ward_id, title, description, latitude, longitude, address
) ON public.complaints TO authenticated;
GRANT UPDATE (
  category_id, ward_id, title, description, latitude, longitude, address,
  priority, status, rejection_reason
) ON public.complaints TO authenticated;
GRANT SELECT ON public.complaint_status_history, public.complaint_images TO authenticated;
GRANT INSERT (complaint_id, storage_path) ON public.complaint_images TO authenticated;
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

ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY complaints_read_authorized
ON public.complaints
FOR SELECT
TO authenticated
USING (
  public.pwm_is_active_admin()
  OR (citizen_id = auth.uid() AND public.pwm_is_active_user())
  OR EXISTS (
    SELECT 1
    FROM public.collection_tasks AS t
    JOIN public.workers AS w ON w.id = t.worker_id
    WHERE t.complaint_id = complaints.id
      AND w.profile_id = auth.uid()
      AND public.pwm_is_active_worker()
  )
);

CREATE POLICY complaints_insert_citizen
ON public.complaints
FOR INSERT
TO authenticated
WITH CHECK (
  citizen_id = auth.uid()
  AND public.pwm_is_active_citizen()
  AND status = 'submitted'
  AND priority = 'normal'
  AND rejection_reason IS NULL
);

CREATE POLICY complaints_update_admin
ON public.complaints
FOR UPDATE
TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY complaint_status_history_read_authorized
ON public.complaint_status_history
FOR SELECT
TO authenticated
USING (public.pwm_can_access_complaint(complaint_id));

CREATE POLICY complaint_images_read_authorized
ON public.complaint_images
FOR SELECT
TO authenticated
USING (public.pwm_can_access_complaint(complaint_id));

CREATE POLICY complaint_images_insert_citizen
ON public.complaint_images
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.complaints AS c
    WHERE c.id = complaint_id
      AND c.citizen_id = auth.uid()
      AND c.status = 'submitted'
  )
);

CREATE POLICY workers_read_self_or_admin
ON public.workers
FOR SELECT
TO authenticated
USING (profile_id = auth.uid() OR public.pwm_is_active_admin());

CREATE POLICY workers_admin_manage
ON public.workers
FOR ALL
TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY collection_tasks_read_assigned_or_admin
ON public.collection_tasks
FOR SELECT
TO authenticated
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

CREATE POLICY collection_tasks_insert_admin
ON public.collection_tasks
FOR INSERT
TO authenticated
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

CREATE POLICY collection_tasks_update_assigned_or_admin
ON public.collection_tasks
FOR UPDATE
TO authenticated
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

CREATE POLICY collection_records_read_authorized
ON public.collection_records
FOR SELECT
TO authenticated
USING (
  public.pwm_is_active_admin()
  OR public.pwm_can_access_collection_task(task_id)
);

CREATE POLICY collection_records_insert_assigned_worker
ON public.collection_records
FOR INSERT
TO authenticated
WITH CHECK (public.pwm_is_assigned_worker(task_id));

COMMIT;
