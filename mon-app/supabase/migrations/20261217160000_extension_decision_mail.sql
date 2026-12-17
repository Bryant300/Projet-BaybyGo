-- COM01 : contexte de l'e-mail envoyé à la famille après une décision de l'agence sur une prolongation.
-- Réservé aux administrateurs, qui voient déjà les adresses des familles (list_customers_for_admin).
-- Seules les décisions définitives (acceptée, refusée) sont renvoyées. Le motif reste dans l'espace famille.
CREATE OR REPLACE FUNCTION public.extension_decision_mail(p_extension_id uuid)
RETURNS TABLE (reference text, status text, new_return_at timestamptz, email text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT babygo_security.is_admin() THEN
    RAISE EXCEPTION 'Accès réservé à l’agence' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT r.reference::text, e.status, e.new_return_at, u.email::text
  FROM public.rental_extensions e
  JOIN public.reservations r ON r.id = e.reservation_id
  JOIN auth.users u ON u.id = r.user_id
  WHERE e.id = p_extension_id
    AND e.status IN ('approved', 'rejected');
END;
$$;

REVOKE ALL ON FUNCTION public.extension_decision_mail(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.extension_decision_mail(uuid) TO authenticated;
