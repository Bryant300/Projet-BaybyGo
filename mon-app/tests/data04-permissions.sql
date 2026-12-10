-- À exécuter uniquement sur une base locale. Tous les objets fictifs sont annulés.
BEGIN;

CREATE TABLE public.data04_default_acl_probe (id integer);
ALTER TABLE public.data04_default_acl_probe ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF (SELECT relowner FROM pg_class WHERE oid = 'public.data04_default_acl_probe'::regclass) <> 'postgres'::regrole
     OR has_table_privilege('anon', 'public.data04_default_acl_probe', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
     OR has_table_privilege('authenticated', 'public.data04_default_acl_probe', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
     OR has_table_privilege('authenticated', 'public.product_units', 'INSERT')
     OR has_any_column_privilege('anon', 'public.product_units', 'INSERT')
     OR NOT has_column_privilege('authenticated', 'public.product_units', 'product_id', 'INSERT')
     OR NOT has_column_privilege('authenticated', 'public.product_units', 'inventory_code', 'INSERT')
     OR has_column_privilege('authenticated', 'public.product_units', 'status', 'INSERT')
  THEN RAISE EXCEPTION 'DATA04 : privilèges de test inattendus.'; END IF;
END $$;

INSERT INTO auth.users (id, email) VALUES
  ('da741000-0000-4000-8000-000000000001', 'data04-acl-famille-fictive@example.invalid'),
  ('da741000-0000-4000-8000-000000000002', 'data04-acl-admin-fictif@example.invalid');
UPDATE public.profiles SET role = 'admin' WHERE id = 'da741000-0000-4000-8000-000000000002';

SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    INSERT INTO public.product_units (product_id, inventory_code)
    SELECT id, 'DATA04-FICTIF-ANON' FROM public.products ORDER BY id LIMIT 1;
    RAISE EXCEPTION 'DATA04 : un visiteur a pu ajouter un exemplaire.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'da741000-0000-4000-8000-000000000001', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id <> auth.uid())
  THEN RAISE EXCEPTION 'DATA04 : profil tiers visible par la famille.'; END IF;

  BEGIN
    INSERT INTO public.product_units (product_id, inventory_code)
    SELECT id, 'DATA04-FICTIF-FAMILLE' FROM public.products ORDER BY id LIMIT 1;
    RAISE EXCEPTION 'DATA04 : une famille a pu ajouter un exemplaire.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub', 'da741000-0000-4000-8000-000000000002', true);
DO $$
DECLARE
  article uuid := (SELECT id FROM public.products WHERE slug = 'poussette-compacte-yoyo2');
  unit_id uuid;
  before_count bigint;
  starts_at timestamptz := now() + interval '14 days';
  ends_at timestamptz := now() + interval '15 days';
BEGIN
  SELECT available_stock INTO STRICT before_count FROM public.get_product_availability(starts_at, ends_at)
  WHERE product_id = article;

  INSERT INTO public.product_units (product_id, inventory_code) VALUES (article, 'DATA04-FICTIF-ADMIN')
  RETURNING id INTO unit_id;

  IF (SELECT available_stock FROM public.get_product_availability(starts_at, ends_at)
      WHERE product_id = article) IS DISTINCT FROM before_count + 1 THEN
    RAISE EXCEPTION 'DATA04 : ajout admin non pris en compte dans le stock louable.';
  END IF;

  PERFORM public.retire_product_unit(unit_id, 'DATA04 retrait fictif');
  IF (SELECT available_stock FROM public.get_product_availability(starts_at, ends_at)
      WHERE product_id = article) IS DISTINCT FROM before_count THEN
    RAISE EXCEPTION 'DATA04 : retrait admin non pris en compte dans le stock louable.';
  END IF;
END $$;

ROLLBACK;
