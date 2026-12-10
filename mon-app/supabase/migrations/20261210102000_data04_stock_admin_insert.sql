BEGIN;

SET LOCAL search_path = '';

DO $$
DECLARE
  units regclass := 'public.product_units'::regclass;
  admin_policy pg_catalog.pg_policy%ROWTYPE;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid = units) THEN
    RAISE EXCEPTION 'DATA04 : la RLS doit être active sur product_units.';
  END IF;

  IF pg_catalog.has_any_column_privilege('anon', units, 'INSERT')
     OR pg_catalog.has_table_privilege('authenticated', units, 'INSERT')
     OR EXISTS (
       SELECT 1 FROM pg_catalog.pg_attribute a
       WHERE a.attrelid = units AND a.attnum > 0 AND NOT a.attisdropped
         AND a.attname NOT IN ('product_id', 'inventory_code')
         AND pg_catalog.has_column_privilege('authenticated', units, a.attnum, 'INSERT')
     ) THEN
    RAISE EXCEPTION 'DATA04 : droits INSERT inattendus sur product_units.';
  END IF;

  -- Un accès INSERT est permissif dès qu'une autre politique permissive
  -- s'applique. S'arrêter en cas de dérive au lieu d'ajouter un second chemin.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy
    WHERE polrelid = units AND polcmd IN ('a', '*')
      AND polname <> 'Admin insert product units'
  ) THEN
    RAISE EXCEPTION 'DATA04 : politique INSERT ou ALL supplémentaire sur product_units.';
  END IF;

  SELECT * INTO admin_policy FROM pg_catalog.pg_policy
  WHERE polrelid = units AND polname = 'Admin insert product units';

  IF NOT FOUND THEN
    CREATE POLICY "Admin insert product units" ON public.product_units
      FOR INSERT TO authenticated WITH CHECK ((SELECT babygo_security.is_admin()));
  ELSIF admin_policy.polcmd <> 'a' OR NOT admin_policy.polpermissive
     OR admin_policy.polroles IS DISTINCT FROM ARRAY['authenticated'::regrole::oid]
     OR admin_policy.polqual IS NOT NULL
     OR pg_catalog.regexp_replace(pg_catalog.pg_get_expr(admin_policy.polwithcheck, units), '[[:space:]]+', '', 'g')
         IS DISTINCT FROM '(SELECTbabygo_security.is_admin()ASis_admin)' THEN
    RAISE EXCEPTION 'DATA04 : la politique admin existante sur product_units diverge.';
  END IF;
END $$;

GRANT INSERT (product_id, inventory_code) ON TABLE public.product_units TO authenticated;

COMMIT;
