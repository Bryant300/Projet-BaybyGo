-- DATA04 après AGENCE02 sans DELETE. Contrôle de fin de chaîne en lecture seule.
DO $$
DECLARE
  notes regclass := 'public.calendar_notes'::regclass;
  admin_check regprocedure := 'babygo_security.is_admin()'::regprocedure;
  relation_name name;
BEGIN
  PERFORM pg_catalog.set_config('search_path', '', true);

  SELECT c.relname INTO relation_name
  FROM pg_catalog.pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
    AND NOT c.relrowsecurity
  ORDER BY c.relname LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'DATA04 : RLS désactivée sur public.%', relation_name;
  END IF;

  SELECT c.relname INTO relation_name
  FROM pg_catalog.pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    AND (pg_catalog.has_table_privilege('anon', c.oid, 'DELETE, TRUNCATE')
         OR pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE, TRUNCATE'))
  ORDER BY c.relname LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'DATA04 : DELETE ou TRUNCATE API inattendu sur public.%', relation_name;
  END IF;

  SELECT c.relname INTO relation_name
  FROM pg_catalog.pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    AND c.relname NOT IN ('categories', 'products', 'product_images')
    AND pg_catalog.has_any_column_privilege('anon', c.oid, 'SELECT')
  ORDER BY c.relname LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'DATA04 : lecture anonyme directe inattendue sur public.%', relation_name;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname IN ('anon', 'authenticated') AND (rolbypassrls OR rolsuper)
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    WHERE c.oid = notes AND (pg_catalog.pg_has_role('authenticated', c.relowner, 'USAGE')
      OR pg_catalog.pg_has_role('authenticated', c.relowner, 'SET'))
  ) THEN
    RAISE EXCEPTION 'DATA04 : un rôle API peut contourner la RLS de calendar_notes.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    JOIN pg_catalog.pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = notes AND a.attname = 'is_active' AND NOT a.attisdropped
      AND a.atttypid = 'pg_catalog.bool'::regtype AND a.attnotnull
      AND pg_catalog.pg_get_expr(d.adbin, d.adrelid) = 'true'
  ) OR pg_catalog.has_any_column_privilege('anon', notes, 'UPDATE')
    OR pg_catalog.has_table_privilege('authenticated', notes, 'UPDATE')
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = notes AND a.attnum > 0 AND NOT a.attisdropped
        AND pg_catalog.has_column_privilege('authenticated', notes, a.attnum, 'UPDATE')
          IS DISTINCT FROM (a.attname IN ('note_date', 'label', 'color', 'is_active'))
    ) THEN
    RAISE EXCEPTION 'DATA04 : colonne is_active ou privilèges UPDATE de calendar_notes non conformes.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid = notes
      AND (p.polcmd IN ('d', '*') OR (p.polcmd = 'w' AND p.polname <> 'Admin update calendar notes'))
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid = notes
      AND p.polcmd = 'w' AND p.polpermissive AND p.polname = 'Admin update calendar notes'
      AND p.polroles = ARRAY['authenticated'::regrole::oid]
      AND pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polqual, notes), '[[:space:]]+', '', 'g')
          = '(SELECTbabygo_security.is_admin()ASis_admin)'
      AND pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polwithcheck, notes), '[[:space:]]+', '', 'g')
          = '(SELECTbabygo_security.is_admin()ASis_admin)'
  ) THEN
    RAISE EXCEPTION 'DATA04 : politique de modification admin de calendar_notes non conforme.';
  END IF;

  -- La politique de modification s’appuie sur le prédicat admin audité.
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p WHERE p.oid = admin_check
      AND p.proowner = 'postgres'::regrole AND p.prosecdef AND p.provolatile = 's'
      AND p.proconfig = ARRAY['search_path=""']
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, chr(13), '')) = '8db684d0b2aaf068a6960d4b1d89b55d'
  ) OR NOT pg_catalog.has_function_privilege('authenticated', admin_check, 'EXECUTE')
    OR pg_catalog.has_function_privilege('anon', admin_check, 'EXECUTE') THEN
    RAISE EXCEPTION 'DATA04 : prédicat administrateur non conforme.';
  END IF;

  IF pg_catalog.has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
     OR pg_catalog.has_column_privilege('anon', 'public.profiles', 'role', 'UPDATE')
     OR pg_catalog.has_any_column_privilege('authenticated', 'public.profiles', 'INSERT')
     OR pg_catalog.has_any_column_privilege('anon', 'public.profiles', 'INSERT') THEN
    RAISE EXCEPTION 'DATA04 : droits API incohérents sur public.profiles.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger t
    JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
    WHERE t.tgrelid = 'public.profiles'::regclass AND t.tgname = 'protect_profile_role'
      AND t.tgenabled IN ('O', 'A') AND t.tgtype = 23 AND t.tgqual IS NULL
      AND p.oid = 'private.protect_profile_role()'::regprocedure AND p.proowner = 'postgres'::regrole
      AND NOT p.prosecdef AND p.proconfig = ARRAY['search_path=""']
      AND pg_catalog.md5(pg_catalog.replace(p.prosrc, chr(13), '')) = '2b32da369962c489fefdc323038f6507'
  ) THEN
    RAISE EXCEPTION 'DATA04 : protection AUTH02 du rôle non conforme.';
  END IF;
END $$;
