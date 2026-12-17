-- COM02 : sélection des rappels à moins de 24 h. Données fictives, annulées en fin de test.
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('eeeeeeee-0000-4000-8000-000000000001', 'rappel-fictif@example.invalid');
INSERT INTO public.reservations (id, reference, user_id, pickup_at, return_at, status, subtotal) VALUES
  ('eeeeeeee-0000-4000-8000-000000000002', 'BG-FICTIF-R1', 'eeeeeeee-0000-4000-8000-000000000001',
   now() + interval '5 hours', now() + interval '3 days', 'confirmed', 10),
  ('eeeeeeee-0000-4000-8000-000000000003', 'BG-FICTIF-R2', 'eeeeeeee-0000-4000-8000-000000000001',
   now() - interval '2 days', now() + interval '6 hours', 'in_progress', 10),
  ('eeeeeeee-0000-4000-8000-000000000004', 'BG-FICTIF-R3', 'eeeeeeee-0000-4000-8000-000000000001',
   now() + interval '3 days', now() + interval '5 days', 'confirmed', 10),
  ('eeeeeeee-0000-4000-8000-000000000005', 'BG-FICTIF-R4', 'eeeeeeee-0000-4000-8000-000000000001',
   now() + interval '2 hours', now() + interval '5 days', 'cancelled', 10);
DO $$
BEGIN
  IF (SELECT string_agg(reference || ':' || kind, ',' ORDER BY reference)
      FROM public.reservation_reminders_due() WHERE reference LIKE 'BG-FICTIF-R%')
     IS DISTINCT FROM 'BG-FICTIF-R1:pickup,BG-FICTIF-R2:return'
  THEN RAISE EXCEPTION 'Rappels incorrects (annulée, lointaine ou mauvais type).'; END IF;
  IF has_function_privilege('authenticated', 'public.reservation_reminders_due()', 'EXECUTE')
    OR has_function_privilege('anon', 'public.reservation_reminders_due()', 'EXECUTE')
  THEN RAISE EXCEPTION 'Adresses des familles exposées aux rôles API.'; END IF;
END $$;
ROLLBACK;
