-- Option A pour revue. Hors migrations actives.
-- À exécuter comme contrôle après la chaîne, jamais en rejouant AUTH02.
DO $$
DECLARE
  notes regclass := 'public.calendar_notes'::regclass;
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      AND (pg_catalog.has_table_privilege('anon', c.oid, 'DELETE')
        OR (c.oid <> notes AND pg_catalog.has_table_privilege('authenticated', c.oid, 'DELETE')))
  ) THEN
    RAISE EXCEPTION 'DATA04 : DELETE API hors du périmètre calendar_notes.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    WHERE c.oid = notes AND c.relrowsecurity
      AND NOT pg_catalog.pg_has_role('authenticated', c.relowner, 'USAGE')
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated' AND (rolbypassrls OR rolsuper)
  ) OR NOT pg_catalog.has_table_privilege('authenticated', notes, 'DELETE')
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid = notes
        AND p.polcmd IN ('d', '*') AND p.polname <> 'Admin delete calendar notes'
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid = notes
        AND p.polcmd = 'd' AND p.polpermissive AND p.polname = 'Admin delete calendar notes'
        AND p.polroles = ARRAY['authenticated'::regrole::oid]
        AND pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polqual, notes), '[[:space:]]+', '', 'g')
          = '(SELECTbabygo_security.is_admin()ASis_admin)'
    ) THEN
    RAISE EXCEPTION 'DATA04 : les conditions de l’exception calendar_notes ne sont pas réunies.';
  END IF;
END $$;
