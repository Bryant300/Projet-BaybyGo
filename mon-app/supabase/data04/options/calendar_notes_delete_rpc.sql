-- Option B pour revue. Hors migrations actives.
-- Le raccordement de supprimerNote() doit être coordonné avec Robin.
CREATE FUNCTION public.agence_delete_calendar_note(p_note_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT babygo_security.is_admin() THEN
    RAISE EXCEPTION 'Accès administrateur obligatoire.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.calendar_notes WHERE id = p_note_id;
  RETURN FOUND;
END $$;

ALTER FUNCTION public.agence_delete_calendar_note(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.agence_delete_calendar_note(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.agence_delete_calendar_note(uuid) TO authenticated;
REVOKE DELETE ON TABLE public.calendar_notes FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF pg_catalog.has_table_privilege('anon', 'public.calendar_notes', 'DELETE')
     OR pg_catalog.has_table_privilege('authenticated', 'public.calendar_notes', 'DELETE') THEN
    RAISE EXCEPTION 'DATA04 : calendar_notes possède un droit DELETE hérité.';
  END IF;
END $$;
