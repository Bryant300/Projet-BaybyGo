BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'agence-fictive@example.invalid'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'famille-fictive@example.invalid'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'autre-famille-fictive@example.invalid');
UPDATE public.profiles SET role = 'admin' WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001';
INSERT INTO public.categories (id, name, slug)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000004', 'Catégorie fictive agence', 'categorie-fictive-agence');
INSERT INTO public.products (id, category_id, name, slug, price_per_day)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000004',
          'Produit fictif agence', 'produit-fictif-agence', 10);
INSERT INTO public.product_units (id, product_id, inventory_code)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000005', 'AGENCE-FICTIF-01');
INSERT INTO public.reservations (id, reference, user_id, pickup_at, return_at, status, subtotal)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000007', 'BG-FICTIF-AGENCE', 'aaaaaaaa-0000-4000-8000-000000000002',
          now() - interval '1 hour', now() + interval '1 hour', 'confirmed', 10);
INSERT INTO public.reservation_items (reservation_id, product_unit_id, start_at, end_at, status, unit_price_per_day, rental_days)
  SELECT id, 'aaaaaaaa-0000-4000-8000-000000000006', pickup_at, return_at, status, 10, 1
  FROM public.reservations WHERE reference = 'BG-FICTIF-AGENCE';

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.record_handover(uuid,text,text)', 'EXECUTE')
    OR has_any_column_privilege('anon', 'public.rental_slips', 'SELECT')
    OR has_table_privilege('authenticated', 'public.operation_log', 'INSERT,UPDATE,DELETE,TRUNCATE')
    OR NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'return-photos' AND NOT public)
  THEN RAISE EXCEPTION 'Droits agence ou bucket privé incorrects.'; END IF;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000002', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.record_handover('aaaaaaaa-0000-4000-8000-000000000007', 'pickup', 'Interdit');
    RAISE EXCEPTION 'Retrait autorisé à une famille.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000001', true);
DO $$
DECLARE
  booking uuid := 'aaaaaaaa-0000-4000-8000-000000000007';
  deposit_id uuid;
BEGIN
  SELECT (public.create_deposit(booking, 300)->>'id')::uuid INTO deposit_id;
  PERFORM public.confirm_deposit_receipt(deposit_id);
  PERFORM public.record_handover(booking, 'pickup', 'Départ fictif');
  IF (SELECT status FROM public.product_units WHERE inventory_code = 'AGENCE-FICTIF-01') IS DISTINCT FROM 'rented'
  THEN RAISE EXCEPTION 'Exemplaire non loué.'; END IF;
  PERFORM public.record_handover(booking, 'return', 'Retour fictif');
  INSERT INTO public.rental_incidents (reservation_id, kind, description, simulated_penalty)
    VALUES (booking, 'damage', 'Dégât fictif', 1);
  PERFORM public.settle_deposit(deposit_id, 10, 'Retenue fictive');
  IF (SELECT refunded_amount FROM public.deposits WHERE id = deposit_id) IS DISTINCT FROM 290
    OR (SELECT status FROM public.product_units WHERE inventory_code = 'AGENCE-FICTIF-01') IS DISTINCT FROM 'cleaning'
    OR (SELECT rentals FROM public.agency_rental_statistics() WHERE product_name = 'Produit fictif agence') IS DISTINCT FROM 1
    OR (SELECT count(*) FROM public.operation_log WHERE reservation_id = booking) < 7
  THEN RAISE EXCEPTION 'Retour, caution, statistiques ou journal incohérents.'; END IF;
  PERFORM public.confirm_cleaning('aaaaaaaa-0000-4000-8000-000000000006', true);
END $$;

SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000003', true);
DO $$
BEGIN
  IF EXISTS (SELECT reservation_id FROM public.rental_slips)
    OR EXISTS (SELECT 1 FROM public.operation_log)
    OR EXISTS (SELECT 1 FROM public.rental_incidents)
    OR EXISTS (SELECT 1 FROM public.agency_rental_statistics())
  THEN RAISE EXCEPTION 'Données privées accessibles à un tiers.'; END IF;
  BEGIN
    PERFORM public.approve_my_slip('aaaaaaaa-0000-4000-8000-000000000007', 'pickup');
    RAISE EXCEPTION 'Validation autorisée à une autre famille.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.rental_incidents (reservation_id, kind, description)
      VALUES ('aaaaaaaa-0000-4000-8000-000000000007', 'damage', 'Interdit');
    RAISE EXCEPTION 'Déclaration autorisée à une autre famille.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000002', true);
DO $$
DECLARE
  booking uuid := 'aaaaaaaa-0000-4000-8000-000000000007';
BEGIN
  PERFORM public.approve_my_slip(booking, 'pickup');
  PERFORM public.approve_my_slip(booking, 'return');
  IF (SELECT count(*) FROM public.rental_slips WHERE reservation_id = booking AND customer_approved_at IS NOT NULL) <> 2
  THEN RAISE EXCEPTION 'Bons manquants.'; END IF;
  BEGIN
    PERFORM public.approve_my_slip(booking, 'return');
    RAISE EXCEPTION 'Double validation du bon.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
