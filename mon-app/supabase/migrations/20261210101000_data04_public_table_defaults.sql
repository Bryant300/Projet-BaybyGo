BEGIN;

-- Un REVOKE limité à public ne peut pas annuler un droit par défaut global.
-- Ne pas modifier les défauts globaux ni ceux des rôles gérés par Supabase.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) a
    WHERE d.defaclrole = 'postgres'::regrole AND d.defaclnamespace = 0
      AND d.defaclobjtype = 'r' AND a.grantee IN (0, 'anon'::regrole, 'authenticated'::regrole)
  ) THEN
    RAISE EXCEPTION 'DATA04 : privilège de table global pour un rôle public ; inventorier avant de modifier les défauts de public.';
  END IF;
END $$;

-- Les futures tables applicatives créées par postgres reçoivent leurs droits
-- API explicitement avec leurs politiques. Les droits actuels restent inchangés.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC, anon, authenticated;

COMMIT;
