BEGIN;

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'complaints') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'collection_tasks') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.collection_tasks;
    END IF;
  END IF;
END;
$migration$;

CREATE OR REPLACE FUNCTION public.pwm_notify_admins_on_complaint()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, notification_type)
  SELECT p.id, 'New complaint received', 'Complaint ' || NEW.complaint_number || ' is ready for review.', 'complaint_update'
  FROM public.profiles AS p
  WHERE p.role = 'admin' AND p.account_status = 'active';
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_complaints_notify_admins
AFTER INSERT ON public.complaints
FOR EACH ROW EXECUTE FUNCTION public.pwm_notify_admins_on_complaint();

CREATE OR REPLACE FUNCTION public.pwm_notify_admins_on_task_completion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF NEW.task_status = 'completed' AND OLD.task_status IS DISTINCT FROM NEW.task_status THEN
    INSERT INTO public.notifications (user_id, title, message, notification_type)
    SELECT p.id, 'Collection completion submitted', 'A worker submitted collection evidence for administrator review.', 'complaint_update'
    FROM public.profiles AS p
    WHERE p.role = 'admin' AND p.account_status = 'active';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_tasks_notify_admins_completion
AFTER UPDATE OF task_status ON public.collection_tasks
FOR EACH ROW EXECUTE FUNCTION public.pwm_notify_admins_on_task_completion();

COMMIT;
