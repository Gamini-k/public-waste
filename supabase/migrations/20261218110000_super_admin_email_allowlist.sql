BEGIN;

-- The named account is the only identity that may exercise Super Admin RLS access.
-- Check the Auth email, not a client-editable profile field.
CREATE OR REPLACE FUNCTION public.pwm_is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN auth.users AS u ON u.id = p.id
    WHERE p.id = auth.uid()
      AND p.role IN ('super_admin', 'admin')
      AND p.account_status = 'active'
      AND pg_catalog.lower(pg_catalog.btrim(u.email)) = 'admin.demo@example.com'
  );
$function$;

CREATE OR REPLACE FUNCTION public.pwm_guard_super_admin_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  auth_email text;
BEGIN
  IF NEW.role <> 'super_admin' THEN
    RETURN NEW;
  END IF;

  SELECT pg_catalog.lower(pg_catalog.btrim(u.email))
  INTO auth_email
  FROM auth.users AS u
  WHERE u.id = NEW.id;

  IF auth_email IS DISTINCT FROM 'admin.demo@example.com' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'Only the authorized Super Admin account may receive this role';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS pwm_profiles_super_admin_email_guard ON public.profiles;
CREATE TRIGGER pwm_profiles_super_admin_email_guard
BEFORE INSERT OR UPDATE OF role ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.pwm_guard_super_admin_email();

REVOKE ALL ON FUNCTION public.pwm_is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pwm_is_super_admin() TO authenticated;
REVOKE ALL ON FUNCTION public.pwm_guard_super_admin_email() FROM PUBLIC, anon, authenticated;

COMMIT;
