BEGIN;

CREATE TABLE public.collection_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ward_id uuid NOT NULL
    REFERENCES public.wards (id) ON DELETE RESTRICT,
  category_id uuid NOT NULL
    REFERENCES public.waste_categories (id) ON DELETE RESTRICT,
  scheduled_date date NOT NULL,
  scheduled_time time NOT NULL,
  schedule_status text NOT NULL DEFAULT 'scheduled'
    CHECK (schedule_status IN ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT collection_schedules_slot_unique
    UNIQUE (ward_id, category_id, scheduled_date, scheduled_time)
);

CREATE INDEX collection_schedules_ward_date_idx
  ON public.collection_schedules (ward_id, scheduled_date, scheduled_time);
CREATE INDEX collection_schedules_category_date_idx
  ON public.collection_schedules (category_id, scheduled_date);
CREATE INDEX collection_schedules_status_date_idx
  ON public.collection_schedules (schedule_status, scheduled_date);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.profiles (id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 2000),
  notification_type text NOT NULL
    CHECK (notification_type IN (
      'complaint_update', 'task_assignment', 'schedule_update', 'system'
    )),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER pwm_collection_schedules_set_updated_at
BEFORE UPDATE ON public.collection_schedules
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE TRIGGER pwm_notifications_set_updated_at
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE INDEX notifications_user_read_created_idx
  ON public.notifications (user_id, is_read, created_at DESC);

CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL UNIQUE
    REFERENCES public.complaints (id) ON DELETE RESTRICT,
  citizen_id uuid NOT NULL
    REFERENCES public.profiles (id) ON DELETE RESTRICT,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comments text CHECK (comments IS NULL OR char_length(btrim(comments)) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feedback_citizen_created_idx
  ON public.feedback (citizen_id, created_at DESC);

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  action text NOT NULL CHECK (char_length(btrim(action)) BETWEEN 1 AND 120),
  entity_type text NOT NULL CHECK (entity_type IN (
    'profile', 'ward', 'waste_category', 'complaint', 'complaint_image',
    'worker', 'collection_task', 'collection_record', 'collection_schedule',
    'notification', 'feedback'
  )),
  entity_id uuid NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX activity_logs_actor_created_idx
  ON public.activity_logs (actor_id, created_at DESC);
CREATE INDEX activity_logs_entity_created_idx
  ON public.activity_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX activity_logs_created_idx
  ON public.activity_logs (created_at DESC);

REVOKE ALL ON public.collection_schedules, public.notifications,
  public.feedback, public.activity_logs FROM anon, authenticated;
GRANT SELECT ON public.collection_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.collection_schedules TO authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;
GRANT SELECT ON public.feedback TO authenticated;
GRANT INSERT (complaint_id, citizen_id, rating, comments)
  ON public.feedback TO authenticated;
GRANT SELECT ON public.activity_logs TO authenticated;

ALTER TABLE public.collection_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY collection_schedules_public_read
ON public.collection_schedules
FOR SELECT
TO anon, authenticated
USING (schedule_status = 'scheduled');

CREATE POLICY collection_schedules_admin_manage
ON public.collection_schedules
FOR ALL
TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY notifications_read_self
ON public.notifications
FOR SELECT
TO authenticated
USING (user_id = auth.uid() AND public.pwm_is_active_user());

CREATE POLICY notifications_mark_read_self
ON public.notifications
FOR UPDATE
TO authenticated
USING (user_id = auth.uid() AND public.pwm_is_active_user())
WITH CHECK (user_id = auth.uid() AND public.pwm_is_active_user());

CREATE POLICY feedback_read_citizen_or_admin
ON public.feedback
FOR SELECT
TO authenticated
USING (citizen_id = auth.uid() OR public.pwm_is_active_admin());

CREATE POLICY feedback_insert_resolved_complaint
ON public.feedback
FOR INSERT
TO authenticated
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

CREATE POLICY activity_logs_admin_read
ON public.activity_logs
FOR SELECT
TO authenticated
USING (public.pwm_is_active_admin());

GRANT ALL ON public.wards, public.waste_categories, public.profiles TO service_role;
GRANT ALL ON public.complaints, public.complaint_status_history,
  public.complaint_images, public.workers, public.collection_tasks,
  public.collection_records TO service_role;
GRANT ALL ON public.collection_schedules, public.notifications,
  public.feedback, public.activity_logs TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.pwm_complaint_number_seq TO service_role;

COMMIT;
