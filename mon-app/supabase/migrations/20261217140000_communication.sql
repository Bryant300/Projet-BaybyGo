-- COM03 messagerie famille / agence, COM05 brouillons de newsletter, SUIVI02 trace des messages.
-- Aucune écriture directe : les messages passent par send_agency_message, qui fixe
-- l'auteur, la famille et le sens du message côté serveur.

CREATE TABLE public.agency_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_agency boolean NOT NULL,
  author_id uuid NOT NULL DEFAULT auth.uid(),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX agency_messages_family ON public.agency_messages (family_id, created_at DESC);
CREATE INDEX agency_messages_author ON public.agency_messages (author_id, created_at DESC);

CREATE TABLE public.newsletter_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 10000),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX newsletter_drafts_recent ON public.newsletter_drafts (created_at DESC);

ALTER TABLE public.agency_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agency_messages, public.newsletter_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.agency_messages TO authenticated;
GRANT SELECT ON public.newsletter_drafts TO authenticated;
GRANT INSERT (subject, body) ON public.newsletter_drafts TO authenticated;

CREATE POLICY "Family or agency reads conversation" ON public.agency_messages FOR SELECT TO authenticated
  USING (family_id = (SELECT auth.uid()) OR (SELECT babygo_security.is_admin()));
CREATE POLICY "Administration reads drafts" ON public.newsletter_drafts FOR SELECT TO authenticated
  USING ((SELECT babygo_security.is_admin()));
CREATE POLICY "Administration writes drafts" ON public.newsletter_drafts FOR INSERT TO authenticated
  WITH CHECK ((SELECT babygo_security.is_admin()) AND created_by = (SELECT auth.uid()));

CREATE FUNCTION public.send_agency_message(p_family uuid, p_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  me uuid := auth.uid();
  agency boolean := babygo_security.is_admin();
  target uuid;
  message text := btrim(coalesce(p_body, ''));
  created uuid;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Connexion requise.' USING ERRCODE = '42501';
  END IF;
  IF char_length(message) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Le message doit contenir entre 1 et 2000 caractères.' USING ERRCODE = '22023';
  END IF;

  IF agency THEN
    target := p_family;
    IF target IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE id = target AND role = 'customer'
    ) THEN
      RAISE EXCEPTION 'Famille introuvable.' USING ERRCODE = '22023';
    END IF;
  ELSE
    -- Une famille n'écrit que dans sa propre conversation, quel que soit p_family.
    IF p_family IS NOT NULL AND p_family <> me THEN
      RAISE EXCEPTION 'Conversation non autorisée.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND role = 'customer') THEN
      RAISE EXCEPTION 'Profil famille introuvable.' USING ERRCODE = '42501';
    END IF;
    target := me;
  END IF;

  -- Garde technique contre l'envoi massif (30 messages par heure et par auteur).
  IF (SELECT count(*) FROM public.agency_messages
      WHERE author_id = me AND created_at > clock_timestamp() - interval '1 hour') >= 30 THEN
    RAISE EXCEPTION 'Trop de messages envoyés. Réessayez plus tard.' USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.agency_messages (family_id, from_agency, author_id, body)
    VALUES (target, agency, me, message)
    RETURNING id INTO created;
  RETURN created;
END $$;
REVOKE ALL ON FUNCTION public.send_agency_message(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.send_agency_message(uuid, text) TO authenticated;

-- SUIVI02 : le journal garde la trace qu'un message a été échangé, jamais son contenu.
CREATE FUNCTION private.log_agency_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.operation_log (reservation_id, event)
    VALUES (NULL, CASE WHEN NEW.from_agency THEN 'Message envoyé par l’agence'
                       ELSE 'Message reçu d’une famille' END);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.log_agency_message() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER log_agency_message AFTER INSERT ON public.agency_messages
  FOR EACH ROW EXECUTE FUNCTION private.log_agency_message();
