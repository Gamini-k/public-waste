BEGIN;

CREATE OR REPLACE FUNCTION public.pwm_handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  raw_full_name text;
  raw_phone text;
  raw_address text;
  raw_ward_id text;
  selected_ward_id uuid;
BEGIN
  raw_full_name := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'full_name'), '');
  raw_phone := COALESCE(
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'phone'), ''),
    NULLIF(pg_catalog.btrim(NEW.phone), '')
  );
  raw_address := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'address'), '');
  raw_ward_id := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'ward_id'), '');

  IF raw_ward_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT w.id
    INTO selected_ward_id
    FROM public.wards AS w
    WHERE w.id = raw_ward_id::uuid;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, address, ward_id)
  VALUES (
    NEW.id,
    pg_catalog.lower(pg_catalog.btrim(NEW.email)),
    CASE
      WHEN pg_catalog.char_length(raw_full_name) BETWEEN 1 AND 160
        THEN raw_full_name
      ELSE NULL
    END,
    CASE
      WHEN pg_catalog.char_length(raw_phone) BETWEEN 7 AND 32
        THEN raw_phone
      ELSE NULL
    END,
    CASE
      WHEN pg_catalog.char_length(raw_address) BETWEEN 1 AND 500
        THEN raw_address
      ELSE NULL
    END,
    selected_ward_id
  );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.pwm_handle_new_auth_user()
  FROM PUBLIC, anon, authenticated;

COMMIT;
