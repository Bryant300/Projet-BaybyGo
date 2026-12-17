CREATE TABLE public.operation_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid REFERENCES public.reservations(id),
  event text NOT NULL,
  performed_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX operation_log_reservation ON public.operation_log (reservation_id, created_at DESC);
CREATE INDEX operation_log_recent ON public.operation_log (created_at DESC);

CREATE TABLE public.rental_slips (
  reservation_id uuid NOT NULL REFERENCES public.reservations(id),
  direction text NOT NULL CHECK (direction IN ('pickup', 'return')),
  reference text NOT NULL,
  equipment text[] NOT NULL CHECK (cardinality(equipment) > 0),
  observations text CHECK (length(observations) <= 1500),
  approved_by uuid NOT NULL,
  approved_at timestamptz NOT NULL,
  customer_approved_at timestamptz,
  PRIMARY KEY (reservation_id, direction)
);

CREATE TABLE public.rental_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.reservations(id),
  kind text NOT NULL CHECK (kind IN ('delay', 'damage', 'loss')),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 1500),
  simulated_penalty numeric(10,2) NOT NULL DEFAULT 0 CHECK (simulated_penalty BETWEEN 0 AND 99999999.99),
  reported_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX rental_incidents_reservation ON public.rental_incidents (reservation_id, created_at);

ALTER TABLE public.operation_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_slips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_incidents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.operation_log, public.rental_slips, public.rental_incidents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.operation_log, public.rental_incidents TO authenticated;
GRANT SELECT (reservation_id, direction, reference, equipment, observations, approved_at, customer_approved_at)
  ON public.rental_slips TO authenticated;
GRANT INSERT (reservation_id, kind, description, simulated_penalty) ON public.rental_incidents TO authenticated;

CREATE POLICY "Administration reads operations" ON public.operation_log FOR SELECT TO authenticated
  USING ((SELECT babygo_security.is_admin()));
CREATE POLICY "Administration reads incidents" ON public.rental_incidents FOR SELECT TO authenticated
  USING ((SELECT babygo_security.is_admin()));
CREATE POLICY "Administration reports incidents" ON public.rental_incidents FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT babygo_security.is_admin()) AND EXISTS (
      SELECT 1 FROM public.reservations r WHERE r.id = reservation_id
        AND r.status IN ('in_progress', 'completed')
        AND (kind <> 'delay' OR coalesce(r.actual_return_at, now()) > r.return_at)
    )
  );
CREATE POLICY "Parties read their slips" ON public.rental_slips FOR SELECT TO authenticated
  USING (
    (SELECT babygo_security.is_admin()) OR EXISTS (
      SELECT 1 FROM public.reservations r WHERE r.id = reservation_id AND r.user_id = (SELECT auth.uid())
    )
  );

CREATE FUNCTION private.capture_rental_handover() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  equipment text[];
BEGIN
  IF NOT babygo_security.is_admin() THEN
    RAISE EXCEPTION 'Validation réservée à l’agence.' USING ERRCODE = '42501';
  END IF;
  SELECT array_agg(p.name || ' · ' || u.inventory_code ORDER BY u.inventory_code)
    INTO equipment
    FROM public.reservation_items i
    JOIN public.product_units u ON u.id = i.product_unit_id
    JOIN public.products p ON p.id = u.product_id
    WHERE i.reservation_id = NEW.id;
  INSERT INTO public.rental_slips (reservation_id, direction, reference, equipment, approved_by, approved_at)
    VALUES (NEW.id, CASE WHEN NEW.status = 'in_progress' THEN 'pickup' ELSE 'return' END,
            NEW.reference, equipment, auth.uid(),
            CASE WHEN NEW.status = 'in_progress' THEN NEW.actual_pickup_at ELSE NEW.actual_return_at END);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_rental_handover() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER record_handover AFTER UPDATE OF status ON public.reservations
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('in_progress', 'completed'))
  EXECUTE FUNCTION private.capture_rental_handover();

CREATE FUNCTION public.record_handover(p_reservation_id uuid, p_direction text, p_observations text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT babygo_security.is_admin() THEN
    RAISE EXCEPTION 'Validation réservée à l’agence.' USING ERRCODE = '42501';
  END IF;
  IF p_direction = 'pickup' THEN
    PERFORM public.confirm_pickup(p_reservation_id);
  ELSIF p_direction = 'return' THEN
    PERFORM public.confirm_return(p_reservation_id);
  ELSE
    RAISE EXCEPTION 'Type de bon invalide.';
  END IF;
  UPDATE public.rental_slips SET observations = nullif(btrim(p_observations), '')
    WHERE reservation_id = p_reservation_id AND direction = p_direction;
  IF NOT FOUND THEN RAISE EXCEPTION 'Le bon n’a pas été enregistré.'; END IF;
END $$;

CREATE FUNCTION public.approve_my_slip(p_reservation_id uuid, p_direction text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.rental_slips s SET customer_approved_at = clock_timestamp()
    FROM public.reservations r
    WHERE s.reservation_id = r.id AND r.id = p_reservation_id AND s.direction = p_direction
      AND r.user_id = auth.uid() AND s.approved_by <> auth.uid()
      AND NOT babygo_security.is_admin() AND s.customer_approved_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bon indisponible ou déjà validé.' USING ERRCODE = '42501';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.record_handover(uuid, text, text), public.approve_my_slip(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_handover(uuid, text, text), public.approve_my_slip(uuid, text) TO authenticated;

CREATE FUNCTION private.log_rental_operation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  booking uuid;
  action text;
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'reservations' THEN
      booking := NEW.id;
      action := CASE
        WHEN TG_OP = 'INSERT' THEN 'Réservation créée'
        WHEN NEW.status = 'cancelled' THEN 'Réservation annulée'
        WHEN NEW.status = 'in_progress' AND OLD.status <> NEW.status THEN 'Retrait enregistré'
        WHEN NEW.status = 'completed' AND OLD.status <> NEW.status THEN 'Retour enregistré'
        ELSE 'Réservation modifiée'
      END;
    WHEN 'rental_slips' THEN
      booking := NEW.reservation_id;
      action := CASE WHEN NEW.direction = 'pickup' THEN 'Bon de départ' ELSE 'Bon de retour' END
                || ' validé par la famille';
    WHEN 'rental_incidents' THEN
      booking := NEW.reservation_id;
      action := 'Incident déclaré';
    WHEN 'rental_extensions' THEN
      booking := NEW.reservation_id;
      action := CASE NEW.status WHEN 'pending' THEN 'Prolongation demandée'
        WHEN 'approved' THEN 'Prolongation acceptée'
        WHEN 'rejected' THEN 'Prolongation refusée' ELSE 'Prolongation annulée' END;
    WHEN 'deposits' THEN
      booking := NEW.reservation_id;
      action := CASE NEW.status WHEN 'pending' THEN 'Caution demandée'
        WHEN 'held' THEN 'Caution reçue' WHEN 'settled' THEN 'Caution soldée' ELSE 'Caution annulée' END;
    WHEN 'product_units' THEN
      action := 'Exemplaire ' || NEW.inventory_code || CASE WHEN TG_OP = 'INSERT' THEN ' ajouté' ELSE ' · état modifié' END;
  END CASE;
  INSERT INTO public.operation_log (reservation_id, event) VALUES (booking, action);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.log_rental_operation() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER log_reservation AFTER INSERT OR UPDATE OF status, pickup_at, return_at ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION private.log_rental_operation();
CREATE TRIGGER log_slip_approval AFTER UPDATE OF customer_approved_at ON public.rental_slips
  FOR EACH ROW EXECUTE FUNCTION private.log_rental_operation();
CREATE TRIGGER log_incident AFTER INSERT ON public.rental_incidents
  FOR EACH ROW EXECUTE FUNCTION private.log_rental_operation();
CREATE TRIGGER log_extension AFTER INSERT OR UPDATE OF status ON public.rental_extensions
  FOR EACH ROW EXECUTE FUNCTION private.log_rental_operation();
CREATE TRIGGER log_deposit AFTER INSERT OR UPDATE OF status ON public.deposits
  FOR EACH ROW EXECUTE FUNCTION private.log_rental_operation();
CREATE TRIGGER log_stock_change AFTER INSERT OR UPDATE OF status ON public.product_units
  FOR EACH ROW EXECUTE FUNCTION private.log_rental_operation();

CREATE FUNCTION public.agency_rental_statistics()
RETURNS TABLE (product_id uuid, product_name text, rentals bigint, days bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT p.id, p.name, count(i.id), coalesce(sum(i.rental_days), 0)
  FROM public.products p
  LEFT JOIN public.product_units u ON u.product_id = p.id
  LEFT JOIN public.reservation_items i ON i.product_unit_id = u.id AND i.status IN ('completed', 'in_progress')
  WHERE (SELECT babygo_security.is_admin())
  GROUP BY p.id, p.name ORDER BY count(i.id) DESC, p.name;
$$;
REVOKE ALL ON FUNCTION public.agency_rental_statistics() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.agency_rental_statistics() TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('return-photos', 'return-photos', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']);

CREATE POLICY "Agency reads private return photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'return-photos' AND (SELECT babygo_security.is_admin()));
CREATE POLICY "Agency uploads completed return photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'return-photos' AND (SELECT babygo_security.is_admin())
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$'
    AND EXISTS (
      SELECT 1 FROM public.reservations r
        WHERE r.id::text = split_part(name, '/', 1) AND r.status = 'completed' AND r.actual_return_at IS NOT NULL
    )
  );
