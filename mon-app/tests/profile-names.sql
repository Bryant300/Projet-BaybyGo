-- AUTH01 / SUIVI01 : noms repris de l'inscription, rôle jamais repris des métadonnées. Données fictives annulées.
BEGIN;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('eeeeeeee-2000-4000-8000-000000000001', 'nom-fictif@example.invalid',
   jsonb_build_object('first_name', E'  Léa\t', 'last_name', 'Fictive', 'role', 'admin')),
  ('eeeeeeee-2000-4000-8000-000000000002', 'sans-nom-fictif@example.invalid', '{}'::jsonb);
DO $$
DECLARE named record; empty record;
BEGIN
  SELECT * INTO named FROM public.profiles WHERE id = 'eeeeeeee-2000-4000-8000-000000000001';
  SELECT * INTO empty FROM public.profiles WHERE id = 'eeeeeeee-2000-4000-8000-000000000002';
  IF named.first_name IS DISTINCT FROM 'Léa' OR named.last_name IS DISTINCT FROM 'Fictive' THEN
    RAISE EXCEPTION 'Noms de l’inscription non repris : %, %', named.first_name, named.last_name;
  END IF;
  IF named.role <> 'customer' THEN RAISE EXCEPTION 'Rôle repris des métadonnées.'; END IF;
  IF empty.first_name IS NOT NULL OR empty.last_name IS NOT NULL OR empty.role <> 'customer' THEN
    RAISE EXCEPTION 'Profil sans nom incorrect.';
  END IF;
END $$;
ROLLBACK;
