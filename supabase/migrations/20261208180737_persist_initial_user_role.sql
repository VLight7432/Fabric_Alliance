-- Persist only the three self-selectable application roles at account creation.
-- Admin remains server-managed and cannot be requested through Auth metadata.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  initial_role public.user_role;
BEGIN
  initial_role := CASE NEW.raw_user_meta_data ->> 'role'
    WHEN 'supplier' THEN 'supplier'::public.user_role
    WHEN 'expert' THEN 'expert'::public.user_role
    ELSE 'buyer'::public.user_role
  END;

  INSERT INTO public.profiles (id, first_name, last_name, company, role)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'first_name',
    NEW.raw_user_meta_data ->> 'last_name',
    NEW.raw_user_meta_data ->> 'company',
    initial_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;