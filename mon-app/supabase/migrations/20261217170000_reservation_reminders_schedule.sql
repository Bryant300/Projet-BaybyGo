-- COM02 : planification horaire des rappels de retrait et de retour.
-- La tâche reste inactive tant que les deux secrets Vault ne sont pas créés par un responsable :
--   reservation_emails_url : URL de la fonction, par exemple https://<projet>.supabase.co/functions/v1/reservation-emails
--   mailer_caller_token    : même valeur que MAILER_CALLER_TOKEN dans les secrets des Edge Functions
-- Aucun secret n'est écrit dans ce fichier. L'idempotence des envois est garantie par le mailer (clé par échéance).
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE OR REPLACE FUNCTION private.call_reservation_reminders()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target text;
  caller_token text;
BEGIN
  SELECT decrypted_secret INTO target FROM vault.decrypted_secrets WHERE name = 'reservation_emails_url';
  SELECT decrypted_secret INTO caller_token FROM vault.decrypted_secrets WHERE name = 'mailer_caller_token';

  IF target IS NULL OR caller_token IS NULL OR target !~ '^https?://[^ ]+/functions/v1/reservation-emails$'
     OR caller_token !~ '^[a-f0-9]{64}$' THEN
    RETURN NULL; -- Non configuré : aucun appel.
  END IF;

  RETURN net.http_post(
    url := target,
    headers := jsonb_build_object('content-type', 'application/json', 'x-mailer-token', caller_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$$;

REVOKE ALL ON FUNCTION private.call_reservation_reminders() FROM PUBLIC, anon, authenticated, service_role;

-- Toutes les heures à la minute 5. cron.schedule remplace une tâche existante du même nom.
SELECT cron.schedule(
  'babygo-reservation-reminders',
  '5 * * * *',
  'SELECT private.call_reservation_reminders()'
);
