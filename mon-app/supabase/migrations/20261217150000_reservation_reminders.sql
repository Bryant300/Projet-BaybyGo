-- COM02 : liste des rappels de retrait et de retour à envoyer dans les prochaines 24 heures.
-- Lecture serveur uniquement (Edge Function reservation-emails avec la clé serveur).
-- L'idempotence est assurée par le registre du mailer COM06 (une clé par réservation et par horaire).
CREATE FUNCTION public.reservation_reminders_due()
RETURNS TABLE (reservation_id uuid, reference text, kind text, due_at timestamptz, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, r.reference, 'pickup', r.pickup_at, u.email::text
  FROM public.reservations r
  JOIN auth.users u ON u.id = r.user_id
  WHERE r.status = 'confirmed'
    AND r.pickup_at > now() AND r.pickup_at <= now() + interval '24 hours'
    AND u.email IS NOT NULL
  UNION ALL
  SELECT r.id, r.reference, 'return', r.return_at, u.email::text
  FROM public.reservations r
  JOIN auth.users u ON u.id = r.user_id
  WHERE r.status = 'in_progress'
    AND r.return_at > now() AND r.return_at <= now() + interval '24 hours'
    AND u.email IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.reservation_reminders_due() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservation_reminders_due() TO service_role;
