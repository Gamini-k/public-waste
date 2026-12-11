BEGIN;

CREATE TABLE public.wards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ward_number integer NOT NULL UNIQUE CHECK (ward_number > 0),
  ward_name text NOT NULL CHECK (char_length(btrim(ward_name)) BETWEEN 1 AND 120),
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX wards_name_lower_unique
  ON public.wards (lower(btrim(ward_name)));

CREATE TABLE public.waste_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX waste_categories_name_lower_unique
  ON public.waste_categories (lower(btrim(name)));

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text CHECK (
    full_name IS NULL OR char_length(btrim(full_name)) BETWEEN 1 AND 160
  ),
  email text NOT NULL CHECK (
    char_length(btrim(email)) BETWEEN 3 AND 320
    AND email = lower(btrim(email))
  ),
  phone text CHECK (
    phone IS NULL OR char_length(btrim(phone)) BETWEEN 7 AND 32
  ),
  address text CHECK (address IS NULL OR char_length(btrim(address)) <= 500),
  ward_id uuid REFERENCES public.wards (id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'citizen'
    CHECK (role IN ('citizen', 'worker', 'admin')),
  account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX profiles_email_lower_unique
  ON public.profiles (lower(email));
CREATE INDEX profiles_ward_id_idx ON public.profiles (ward_id);
CREATE INDEX profiles_role_status_idx ON public.profiles (role, account_status);

CREATE FUNCTION public.pwm_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE TRIGGER pwm_wards_set_updated_at
BEFORE UPDATE ON public.wards
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE TRIGGER pwm_waste_categories_set_updated_at
BEFORE UPDATE ON public.waste_categories
FOR EACH ROW
EXECUTE FUNCTION public.pwm_set_updated_at();

CREATE FUNCTION public.pwm_handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (
    NEW.id,
    pg_catalog.lower(pg_catalog.btrim(NEW.email)),
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    COALESCE(
      NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'phone'), ''),
      NULLIF(pg_catalog.btrim(NEW.phone), '')
    )
  );
  RETURN NEW;
END;
$function$;

INSERT INTO public.profiles (id, email, full_name, phone)
SELECT
  u.id,
  pg_catalog.lower(pg_catalog.btrim(u.email)),
  NULLIF(pg_catalog.btrim(u.raw_user_meta_data ->> 'full_name'), ''),
  COALESCE(
    NULLIF(pg_catalog.btrim(u.raw_user_meta_data ->> 'phone'), ''),
    NULLIF(pg_catalog.btrim(u.phone), '')
  )
FROM auth.users AS u
WHERE u.email IS NOT NULL;

CREATE TRIGGER pwm_create_profile_for_auth_user
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.pwm_handle_new_auth_user();

CREATE FUNCTION public.pwm_sync_auth_user_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    UPDATE public.profiles
    SET email = pg_catalog.lower(pg_catalog.btrim(NEW.email))
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pwm_sync_profile_email
AFTER UPDATE OF email ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.pwm_sync_auth_user_email();

CREATE FUNCTION public.pwm_is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.account_status = 'active'
  );
$function$;

CREATE FUNCTION public.pwm_is_active_citizen()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.role = 'citizen'
      AND p.account_status = 'active'
  );
$function$;

CREATE FUNCTION public.pwm_is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.account_status = 'active'
  );
$function$;

REVOKE ALL ON FUNCTION public.pwm_set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_sync_auth_user_email() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pwm_is_active_user() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pwm_is_active_citizen() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pwm_is_active_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pwm_is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_is_active_citizen() TO authenticated;
GRANT EXECUTE ON FUNCTION public.pwm_is_active_admin() TO authenticated;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
REVOKE ALL ON public.wards, public.waste_categories, public.profiles
  FROM anon, authenticated;
GRANT SELECT ON public.wards, public.waste_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.wards, public.waste_categories TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone, address, ward_id) ON public.profiles TO authenticated;

ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waste_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY wards_public_read
ON public.wards
FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY wards_admin_manage
ON public.wards
FOR ALL
TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY waste_categories_public_read
ON public.waste_categories
FOR SELECT
TO anon, authenticated
USING (active);

CREATE POLICY waste_categories_admin_manage
ON public.waste_categories
FOR ALL
TO authenticated
USING (public.pwm_is_active_admin())
WITH CHECK (public.pwm_is_active_admin());

CREATE POLICY profiles_read_self_or_admin
ON public.profiles
FOR SELECT
TO authenticated
USING (id = auth.uid() OR public.pwm_is_active_admin());

CREATE POLICY profiles_update_self
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid() AND public.pwm_is_active_user())
WITH CHECK (id = auth.uid() AND public.pwm_is_active_user());

COMMIT;
