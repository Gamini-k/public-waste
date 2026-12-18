BEGIN;

-- Super Admin account lifecycle control for Ward Admins. The function derives
-- the actor from auth.uid(), validates the target role, and records the change.
CREATE OR REPLACE FUNCTION public.pwm_super_admin_set_ward_admin_status(
  target_profile_id uuid,
  target_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  previous_status text;
BEGIN
  IF NOT public.pwm_is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Only an active Super Admin can manage Ward Admin accounts';
  END IF;

  IF target_profile_id IS NULL
    OR target_status IS NULL
    OR target_status NOT IN ('active', 'suspended', 'disabled') THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Invalid Ward Admin account status';
  END IF;

  IF target_profile_id = auth.uid() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'You cannot deactivate your own administrator account';
  END IF;

  SELECT account_status
  INTO previous_status
  FROM public.profiles
  WHERE id = target_profile_id AND role = 'ward_admin'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Ward Admin profile not found';
  END IF;

  IF previous_status = target_status THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET account_status = target_status
  WHERE id = target_profile_id;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'ward_admin_account_status_updated',
    'ward_admin',
    target_profile_id,
    pg_catalog.jsonb_build_object(
      'previous_status', previous_status,
      'new_status', target_status
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.pwm_super_admin_update_ward_admin_details(
  target_profile_id uuid,
  target_full_name text,
  target_phone text,
  target_address text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.pwm_is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Only an active Super Admin can manage Ward Admin accounts';
  END IF;

  IF target_profile_id IS NULL
    OR char_length(pg_catalog.btrim(COALESCE(target_full_name, ''))) NOT BETWEEN 2 AND 160
    OR char_length(COALESCE(target_phone, '')) > 32
    OR char_length(COALESCE(target_address, '')) > 500 THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Invalid Ward Admin profile details';
  END IF;

  UPDATE public.profiles
  SET full_name = pg_catalog.btrim(target_full_name),
      phone = NULLIF(pg_catalog.btrim(target_phone), ''),
      address = NULLIF(pg_catalog.btrim(target_address), '')
  WHERE id = target_profile_id AND role = 'ward_admin';

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002',
      MESSAGE = 'Ward Admin profile not found';
  END IF;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'ward_admin_profile_updated',
    'ward_admin',
    target_profile_id,
    '{}'::jsonb
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_super_admin_set_ward_admin_status(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_super_admin_set_ward_admin_status(uuid, text)
  TO authenticated;
REVOKE ALL ON FUNCTION public.pwm_super_admin_update_ward_admin_details(uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_super_admin_update_ward_admin_details(uuid, text, text, text)
  TO authenticated;

COMMIT;
