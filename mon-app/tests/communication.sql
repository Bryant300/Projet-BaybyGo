-- COM03 / COM05 / SUIVI02 : messagerie et brouillons de newsletter. Données fictives, annulées en fin de test.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('cccccccc-0000-4000-8000-000000000001', 'agence-com-fictive@example.invalid'),
  ('cccccccc-0000-4000-8000-000000000002', 'famille-com-fictive@example.invalid'),
  ('cccccccc-0000-4000-8000-000000000003', 'autre-famille-com-fictive@example.invalid');
UPDATE public.profiles SET role = 'admin' WHERE id = 'cccccccc-0000-4000-8000-000000000001';

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.send_agency_message(uuid,text)', 'EXECUTE')
    OR has_any_column_privilege('anon', 'public.agency_messages', 'SELECT')
    OR has_any_column_privilege('anon', 'public.newsletter_drafts', 'SELECT')
    OR has_table_privilege('authenticated', 'public.agency_messages', 'INSERT,UPDATE,DELETE,TRUNCATE')
    OR has_table_privilege('authenticated', 'public.newsletter_drafts', 'UPDATE,DELETE,TRUNCATE')
  THEN RAISE EXCEPTION 'Droits de messagerie ou de newsletter trop larges.'; END IF;
END $$;

SET LOCAL ROLE authenticated;

-- La famille écrit dans sa conversation ; elle ne peut ni viser une autre famille, ni écrire directement.
SELECT set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000002', true);
DO $$
BEGIN
  PERFORM public.send_agency_message(NULL, '  Bonjour, question fictive.  ');
  IF (SELECT body FROM public.agency_messages) IS DISTINCT FROM 'Bonjour, question fictive.'
    OR (SELECT from_agency FROM public.agency_messages)
  THEN RAISE EXCEPTION 'Message famille mal enregistré.'; END IF;
  BEGIN
    PERFORM public.send_agency_message('cccccccc-0000-4000-8000-000000000003', 'Usurpation');
    RAISE EXCEPTION 'Message accepté dans la conversation d’une autre famille.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.send_agency_message(NULL, '   ');
    RAISE EXCEPTION 'Message vide accepté.';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    INSERT INTO public.agency_messages (family_id, from_agency, body)
      VALUES ('cccccccc-0000-4000-8000-000000000002', true, 'Faux message agence');
    RAISE EXCEPTION 'Insertion directe autorisée.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.newsletter_drafts (subject, body) VALUES ('Interdit', 'Interdit');
    RAISE EXCEPTION 'Brouillon créé par une famille.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF EXISTS (SELECT 1 FROM public.newsletter_drafts) OR EXISTS (SELECT 1 FROM public.operation_log)
  THEN RAISE EXCEPTION 'Données d’administration lisibles par une famille.'; END IF;
END $$;

-- L'agence répond, lit la conversation et prépare un brouillon.
SELECT set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000001', true);
DO $$
BEGIN
  PERFORM public.send_agency_message('cccccccc-0000-4000-8000-000000000002', 'Réponse fictive de l’agence.');
  IF (SELECT count(*) FROM public.agency_messages WHERE family_id = 'cccccccc-0000-4000-8000-000000000002') <> 2
    OR NOT EXISTS (SELECT 1 FROM public.agency_messages WHERE from_agency
                   AND author_id = 'cccccccc-0000-4000-8000-000000000001')
  THEN RAISE EXCEPTION 'Réponse agence absente.'; END IF;
  BEGIN
    PERFORM public.send_agency_message(NULL, 'Sans destinataire');
    RAISE EXCEPTION 'Message agence sans famille accepté.';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.send_agency_message('cccccccc-0000-4000-8000-000000000001', 'Vers un administrateur');
    RAISE EXCEPTION 'Message vers un compte non famille accepté.';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  INSERT INTO public.newsletter_drafts (subject, body) VALUES ('Objet fictif', 'Contenu fictif');
  IF (SELECT created_by FROM public.newsletter_drafts WHERE subject = 'Objet fictif' AND body = 'Contenu fictif') IS DISTINCT FROM 'cccccccc-0000-4000-8000-000000000001'
  THEN RAISE EXCEPTION 'Auteur du brouillon incorrect.'; END IF;
  IF (SELECT count(*) FROM public.operation_log WHERE event LIKE 'Message%'
      AND performed_by::text LIKE 'cccccccc-0000-4000-8000-%') <> 2
    OR EXISTS (SELECT 1 FROM public.operation_log WHERE event LIKE '%fictive%')
  THEN RAISE EXCEPTION 'Journal des messages incorrect ou contenu exposé.'; END IF;
END $$;

-- Une autre famille ne voit rien de la conversation.
SELECT set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000003', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.agency_messages)
  THEN RAISE EXCEPTION 'Conversation visible par une autre famille.'; END IF;
END $$;

-- Garde anti-envoi massif.
SELECT set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000002', true);
DO $$
BEGIN
  FOR i IN 1..29 LOOP
    PERFORM public.send_agency_message(NULL, 'Message fictif ' || i);
  END LOOP;
  BEGIN
    PERFORM public.send_agency_message(NULL, 'Un de trop');
    RAISE EXCEPTION 'Limite d’envoi non appliquée.';
  EXCEPTION WHEN program_limit_exceeded THEN NULL; END;
END $$;

ROLLBACK;
