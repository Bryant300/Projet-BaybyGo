-- Régression du calendrier sans DELETE, dans des transactions annulées.
BEGIN;
\ir ../supabase/migrations/20261210150000_data04_public_security_checks_no_delete.sql

INSERT INTO auth.users (id, email) VALUES
  ('da742000-0000-4000-8000-000000000001', 'data04-calendrier-famille@example.invalid'),
  ('da742000-0000-4000-8000-000000000002', 'data04-calendrier-admin@example.invalid');
UPDATE public.profiles SET role = 'admin' WHERE id = 'da742000-0000-4000-8000-000000000002';
INSERT INTO public.calendar_notes (id, note_date, label, is_active) VALUES
  ('da742000-0000-4000-8000-000000000003', current_date, 'DATA04 note active fictive', true),
  ('da742000-0000-4000-8000-000000000004', current_date, 'DATA04 note inactive fictive', false);

SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    UPDATE public.calendar_notes SET is_active = false WHERE id = 'da742000-0000-4000-8000-000000000003';
    RAISE EXCEPTION 'Modification visiteur inattendue.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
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
  UPDATE public.calendar_notes SET is_active = false WHERE id = 'da742000-0000-4000-8000-000000000003';
  IF FOUND THEN RAISE EXCEPTION 'Modification famille inattendue.'; END IF;

  BEGIN
    DELETE FROM public.calendar_notes WHERE id = 'da742000-0000-4000-8000-000000000003';
    RAISE EXCEPTION 'Suppression famille inattendue.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub', 'da742000-0000-4000-8000-000000000002', true);
DO $$
DECLARE
  admin_note_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.calendar_notes
    WHERE id = 'da742000-0000-4000-8000-000000000003' AND is_active)
    OR NOT EXISTS (SELECT 1 FROM public.calendar_notes
    WHERE id = 'da742000-0000-4000-8000-000000000004' AND NOT is_active) THEN
    RAISE EXCEPTION 'État initial des notes non conservé.';
  END IF;

  INSERT INTO public.calendar_notes (note_date, label, color)
  VALUES (current_date, 'DATA04 note admin fictive', 'blue') RETURNING id INTO admin_note_id;

  UPDATE public.calendar_notes
  SET label = 'DATA04 note admin modifiée', color = 'purple', is_active = false
  WHERE id = admin_note_id AND is_active;
  IF NOT EXISTS (
    SELECT 1 FROM public.calendar_notes WHERE id = admin_note_id
      AND label = 'DATA04 note admin modifiée' AND color = 'purple'
      AND NOT is_active AND created_by = auth.uid()
  ) THEN RAISE EXCEPTION 'Le cycle de gestion admin est incomplet.'; END IF;

  BEGIN
    DELETE FROM public.calendar_notes WHERE id = admin_note_id;
    RAISE EXCEPTION 'Suppression admin inattendue.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
ROLLBACK;

-- Deux refus attendus. La transaction est annulée après chaque contrôle.
BEGIN;
GRANT DELETE ON TABLE public.calendar_notes TO authenticated;
\set ON_ERROR_STOP off
\ir ../supabase/migrations/20261210150000_data04_public_security_checks_no_delete.sql
\set guard_sqlstate :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'guard_sqlstate' = 'P0001' AS guard_refused \gset
\if :guard_refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Le contrôle global doit refuser DELETE sur calendar_notes.'; END $$;
\endif

BEGIN;
CREATE POLICY "DATA04 test politique concurrente" ON public.calendar_notes
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
\set ON_ERROR_STOP off
\ir ../supabase/migrations/20261210150000_data04_public_security_checks_no_delete.sql
\set guard_sqlstate :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'guard_sqlstate' = 'P0001' AS guard_refused \gset
\if :guard_refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Le contrôle global doit refuser une politique UPDATE concurrente.'; END $$;
\endif
