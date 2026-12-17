-- COM01 (décision de prolongation) et COM02 (planification). Données fictives, annulées en fin de test.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('eeeeeeee-1000-4000-8000-000000000001', 'prolongation-famille@example.invalid'),
  ('eeeeeeee-1000-4000-8000-000000000002', 'prolongation-admin@example.invalid');
UPDATE public.profiles SET role = 'admin' WHERE id = 'eeeeeeee-1000-4000-8000-000000000002';
INSERT INTO public.reservations (id, reference, user_id, pickup_at, return_at, status, subtotal) VALUES
  ('eeeeeeee-1000-4000-8000-000000000003', 'BG-FICTIF-P1', 'eeeeeeee-1000-4000-8000-000000000001',
   now() - interval '1 day', now() + interval '2 days', 'in_progress', 10);
INSERT INTO public.rental_extensions
  (id, reservation_id, requested_by, old_return_at, new_return_at, additional_days, additional_amount, status, decided_by, decided_at, decision_reason)
VALUES
  ('eeeeeeee-1000-4000-8000-000000000004', 'eeeeeeee-1000-4000-8000-000000000003', 'eeeeeeee-1000-4000-8000-000000000001',
   now() + interval '2 days', now() + interval '4 days', 2, 12, 'approved', 'eeeeeeee-1000-4000-8000-000000000002', now(), NULL),
  ('eeeeeeee-1000-4000-8000-000000000005', 'eeeeeeee-1000-4000-8000-000000000003', 'eeeeeeee-1000-4000-8000-000000000001',
   now() + interval '2 days', now() + interval '5 days', 3, 18, 'rejected', 'eeeeeeee-1000-4000-8000-000000000002', now(), 'Matériel réservé ensuite');

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.extension_decision_mail(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Un visiteur peut lire le contexte d’un e-mail.';
  END IF;
  IF has_function_privilege('authenticated', 'private.call_reservation_reminders()', 'EXECUTE')
    OR has_function_privilege('service_role', 'private.call_reservation_reminders()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Le déclenchement des rappels est exposé.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'babygo-reservation-reminders' AND schedule = '5 * * * *') THEN
    RAISE EXCEPTION 'Tâche horaire des rappels absente.';
  END IF;
  -- Sans secrets Vault, la tâche ne contacte rien.
  IF private.call_reservation_reminders() IS NOT NULL THEN
    RAISE EXCEPTION 'Appel émis sans configuration.';
  END IF;
END $$;

-- Une famille ne peut pas lire le contexte, même pour sa propre réservation.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'eeeeeeee-1000-4000-8000-000000000001', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.extension_decision_mail('eeeeeeee-1000-4000-8000-000000000004');
    RAISE EXCEPTION 'Lecture famille inattendue.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- L'agence obtient l'adresse de la famille et l'issue de la décision.
SELECT set_config('request.jwt.claim.sub', 'eeeeeeee-1000-4000-8000-000000000002', true);
DO $$
DECLARE approved record; rejected record;
BEGIN
  SELECT * INTO approved FROM public.extension_decision_mail('eeeeeeee-1000-4000-8000-000000000004');
  SELECT * INTO rejected FROM public.extension_decision_mail('eeeeeeee-1000-4000-8000-000000000005');
  IF approved.reference IS DISTINCT FROM 'BG-FICTIF-P1' OR approved.status <> 'approved'
    OR approved.email <> 'prolongation-famille@example.invalid' THEN
    RAISE EXCEPTION 'Contexte de la prolongation acceptée incorrect.';
  END IF;
  IF rejected.status IS DISTINCT FROM 'rejected' THEN RAISE EXCEPTION 'Refus non renvoyé.'; END IF;
  IF EXISTS (SELECT 1 FROM public.extension_decision_mail(gen_random_uuid())) THEN
    RAISE EXCEPTION 'Demande inconnue renvoyée.';
  END IF;
END $$;
RESET ROLE;

-- Avec des secrets fictifs pointant vers une adresse locale, la tâche prépare un seul appel HTTP.
SELECT vault.create_secret('http://127.0.0.1:9/functions/v1/reservation-emails', 'reservation_emails_url');
SELECT vault.create_secret(repeat('a', 64), 'mailer_caller_token');
DO $$
BEGIN
  IF private.call_reservation_reminders() IS NULL THEN RAISE EXCEPTION 'Appel non préparé malgré la configuration.'; END IF;
END $$;
ROLLBACK;
