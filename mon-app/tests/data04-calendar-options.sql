-- Régression du calendrier et du contrôle global, dans des transactions annulées.
BEGIN;
\ir ../supabase/migrations/20261210103000_data04_public_security_checks.sql

INSERT INTO auth.users (id, email) VALUES
  ('da742000-0000-4000-8000-000000000001', 'data04-option-a-famille@example.invalid'),
  ('da742000-0000-4000-8000-000000000002', 'data04-option-a-admin@example.invalid');
UPDATE public.profiles SET role = 'admin' WHERE id = 'da742000-0000-4000-8000-000000000002';
INSERT INTO public.calendar_notes (id, note_date, label)
VALUES ('da742000-0000-4000-8000-000000000003', current_date, 'DATA04 option A fictive');

SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    DELETE FROM public.calendar_notes WHERE id = 'da742000-0000-4000-8000-000000000003';
    RAISE EXCEPTION 'Suppression visiteur inattendue.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'da742000-0000-4000-8000-000000000001', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.calendar_notes) THEN
    RAISE EXCEPTION 'La famille peut lire des notes.';
  END IF;
  DELETE FROM public.calendar_notes WHERE id = 'da742000-0000-4000-8000-000000000003';
  IF FOUND THEN RAISE EXCEPTION 'Suppression famille inattendue.'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', 'da742000-0000-4000-8000-000000000002', true);
DO $$
DECLARE
  admin_note_id uuid;
BEGIN
  DELETE FROM public.calendar_notes WHERE id = 'da742000-0000-4000-8000-000000000003';
  IF NOT FOUND THEN RAISE EXCEPTION 'Suppression admin attendue.'; END IF;

  INSERT INTO public.calendar_notes (note_date, label, color)
  VALUES (current_date, 'DATA04 note admin fictive', 'blue') RETURNING id INTO admin_note_id;

  UPDATE public.calendar_notes SET label = 'DATA04 note admin modifiée', color = 'purple'
  WHERE id = admin_note_id;
  IF NOT EXISTS (
    SELECT 1 FROM public.calendar_notes WHERE id = admin_note_id
      AND label = 'DATA04 note admin modifiée' AND color = 'purple' AND created_by = auth.uid()
  ) THEN RAISE EXCEPTION 'Le cycle de gestion admin est incomplet.'; END IF;

  DELETE FROM public.calendar_notes WHERE id = admin_note_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'La note créée par l’admin doit pouvoir être supprimée.'; END IF;
END $$;
ROLLBACK;

-- Deux refus attendus. La transaction est annulée après chaque contrôle.
BEGIN;
CREATE TABLE public.data04_security_probe (id integer);
ALTER TABLE public.data04_security_probe ENABLE ROW LEVEL SECURITY;
GRANT DELETE ON TABLE public.data04_security_probe TO authenticated;
\set ON_ERROR_STOP off
\ir ../supabase/migrations/20261210103000_data04_public_security_checks.sql
\set guard_sqlstate :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'guard_sqlstate' = 'P0001' AS guard_refused \gset
\if :guard_refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Le contrôle global doit refuser DELETE sur une autre table.'; END $$;
\endif

BEGIN;
CREATE POLICY "DATA04 test refus suppression calendrier" ON public.calendar_notes
  FOR DELETE TO authenticated USING (true);
\set ON_ERROR_STOP off
\ir ../supabase/migrations/20261210103000_data04_public_security_checks.sql
\set guard_sqlstate :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'guard_sqlstate' = 'P0001' AS guard_refused \gset
\if :guard_refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Le contrôle global doit refuser une deuxième politique de suppression.'; END $$;
\endif
