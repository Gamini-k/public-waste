BEGIN;

CREATE TABLE public.system_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  value text NOT NULL CHECK (char_length(value) <= 5000),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.system_settings TO authenticated;

CREATE POLICY system_settings_admin_read ON public.system_settings
FOR SELECT TO authenticated USING (public.pwm_is_active_admin());
CREATE POLICY system_settings_admin_write ON public.system_settings
FOR INSERT TO authenticated WITH CHECK (public.pwm_is_active_admin());
CREATE POLICY system_settings_admin_update ON public.system_settings
FOR UPDATE TO authenticated USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE OR REPLACE FUNCTION public.pwm_set_system_setting_updated_by()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_system_settings_updated
BEFORE INSERT OR UPDATE ON public.system_settings
FOR EACH ROW EXECUTE FUNCTION public.pwm_set_system_setting_updated_by();

CREATE OR REPLACE FUNCTION public.pwm_admin_update_profile_details(
  target_profile_id uuid, target_full_name text, target_phone text, target_address text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF NOT public.pwm_is_active_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'An active administrator is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = target_profile_id AND role <> 'admin') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Only citizen and worker profiles may be edited';
  END IF;
  UPDATE public.profiles
  SET full_name = NULLIF(pg_catalog.btrim(target_full_name), ''),
      phone = NULLIF(pg_catalog.btrim(target_phone), ''),
      address = NULLIF(pg_catalog.btrim(target_address), '')
  WHERE id = target_profile_id;
  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), 'profile_details_updated', 'profile', target_profile_id, '{}'::jsonb);
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_admin_update_profile_details(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pwm_admin_update_profile_details(uuid, text, text, text) TO authenticated;

INSERT INTO public.system_settings (key, value, description) VALUES
  ('maintenance_mode', 'false', 'When enabled, display the maintenance state to administrators.'),
  ('default_task_unit', 'kg', 'Default unit shown when recording collection evidence.')
ON CONFLICT (key) DO NOTHING;

COMMIT;
