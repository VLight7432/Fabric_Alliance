CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.notify_suppliers_new_production_need()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT
    profile.id,
    'capacity',
    'Nouvelle demande de prix',
    format('%s · %s · échéance %s', NEW.title, NEW.process, COALESCE(NEW.deadline::text, 'à définir')),
    jsonb_build_object(
      'route', 'capacity',
      'action', 'Voir la demande',
      'severity', CASE WHEN NEW.urgency = 'urgent' THEN 'high' ELSE 'medium' END,
      'production_need_id', NEW.id
    )
  FROM public.profiles AS profile
  WHERE profile.role = 'supplier'::public.user_role
    AND profile.id <> NEW.buyer_id;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.notify_buyers_new_expert_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, data)
  SELECT
    profile.id,
    'expertise',
    'Nouveau profil expert disponible',
    format('%s · %s', NEW.title, NEW.domain),
    jsonb_build_object(
      'route', 'expertise',
      'action', 'Découvrir le profil',
      'severity', 'low',
      'expert_id', NEW.id
    )
  FROM public.profiles AS profile
  WHERE profile.role = 'buyer'::public.user_role
    AND profile.id <> NEW.id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.notify_suppliers_new_production_need() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.notify_buyers_new_expert_profile() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_notify_suppliers_new_production_need ON public.production_needs;
CREATE TRIGGER trg_notify_suppliers_new_production_need
  AFTER INSERT ON public.production_needs
  FOR EACH ROW
  WHEN (NEW.status = 'open'::public.mission_status)
  EXECUTE FUNCTION private.notify_suppliers_new_production_need();

DROP TRIGGER IF EXISTS trg_notify_suppliers_published_production_need ON public.production_needs;
CREATE TRIGGER trg_notify_suppliers_published_production_need
  AFTER UPDATE OF status ON public.production_needs
  FOR EACH ROW
  WHEN (
    NEW.status = 'open'::public.mission_status
    AND OLD.status IS DISTINCT FROM 'open'::public.mission_status
  )
  EXECUTE FUNCTION private.notify_suppliers_new_production_need();

DROP TRIGGER IF EXISTS trg_notify_buyers_new_expert_profile ON public.experts;
CREATE TRIGGER trg_notify_buyers_new_expert_profile
  AFTER INSERT ON public.experts
  FOR EACH ROW
  WHEN (NEW.availability = 'available')
  EXECUTE FUNCTION private.notify_buyers_new_expert_profile();

DROP TRIGGER IF EXISTS trg_notify_buyers_available_expert_profile ON public.experts;
CREATE TRIGGER trg_notify_buyers_available_expert_profile
  AFTER UPDATE OF availability, verified ON public.experts
  FOR EACH ROW
  WHEN (
    NEW.availability = 'available'
    AND (
      OLD.availability IS DISTINCT FROM 'available'
      OR OLD.verified IS DISTINCT FROM TRUE
    )
  )
  EXECUTE FUNCTION private.notify_buyers_new_expert_profile();