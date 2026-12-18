# Mailer transactionnel Baby GO · COM06

## Formulaire public de contact

La page `/contact` appelle la fonction publique `contact`. Le serveur fixe le destinataire avec
`CONTACT_RECIPIENT` (adresse de réception validée par l’équipe). Configurer cette variable dans
Supabase uniquement. Aucun secret serveur ne doit être ajouté aux variables Vite.

Depuis `mon-app`, sur le projet Supabase prévu, déployer dans cet ordre :

1. `supabase functions deploy send-email` pour activer le modèle `contact`.
2. `supabase functions deploy contact` pour accepter les demandes publiques.

Le registre COM06 et le mailer Brevo doivent être opérationnels en mode production.
Le mode test du mailer refuse les messages métier. Ne pas changer le mode d’un projet
partagé sans coordination. Vérifier la réception avec une boîte de test autorisée.
Le statut 202 confirme uniquement l’acceptation par Brevo. Les messages identiques
sont dédupliqués par heure UTC. Le quota global est partagé avec les réservations :
prévoir une protection antispam dédiée avant une ouverture au grand public.

## Architecture

`send-email` valide le jeton et le message serveur-à-serveur. `_shared/mailEventId.ts` dérive l’identifiant de production et `_shared/mailRegistry.ts` réserve l’envoi dans PostgreSQL avant tout appel à Brevo. `_shared/emailTemplates.ts` prépare les versions HTML et texte et `_shared/mailer.ts` les envoie. Les fonctions métier déterminent l’adresse et les données de l’événement avec leurs propres contrôles métier.

La requête contient `recipient`, `template`, `params` et un identifiant. En test, l’identifiant est `eventId`, un UUID v4 fourni par l’environnement. En production, la requête fournit `eventKey`, une clé métier stable dont le mailer dérive un UUID v5 à partir du modèle et d’un espace de noms fixe. Le transport TypeScript accepte aussi du contenu créé en interne. Les intégrations métier doivent passer par l’Edge Function pour bénéficier des quotas et du registre.

## Brevo et expéditeur

1. Utiliser le compte Brevo approuvé par l’équipe et vérifier que l’envoi transactionnel est activé.
2. Authentifier le domaine expéditeur avec les enregistrements DNS indiqués par Brevo. Ajouter l’adresse et le nom de l’expéditeur dans **Expéditeurs, domaines et IP dédiées** et suivre l’étape de vérification si Brevo la demande.
3. Créer une clé API pour le mailer dans Brevo et la stocker dans les secrets du runtime Edge. Utiliser l’adresse expéditrice vérifiée dans la configuration. [Configuration du domaine Brevo](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC) · [Création d’un expéditeur](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)

Le transport utilise `POST https://api.brevo.com/v3/smtp/email`, l’en-tête HTTP `api-key`, un corps JSON et une seule version de message. Le corps contient `htmlContent` et `textContent`. L’UUID va dans `headers.idempotencyKey` du corps selon le format documenté par Brevo. [API transactionnelle Brevo](https://developers.brevo.com/reference/send-transac-email) · [Idempotence Brevo](https://developers.brevo.com/docs/heterogenous-versions-batch-emails)

## Configuration serveur

Copier `supabase/functions/.env.example` dans `supabase/functions/.env.mailer` pour le lancement local. Ce fichier est ignoré par Git. En hébergement, stocker les valeurs via les secrets des Edge Functions et les tenir hors de Vite, du frontend et des journaux. [Secrets Supabase Edge Functions](https://supabase.com/docs/guides/functions/secrets)

| Variable | Valeur |
|---|---|
| `BREVO_API_KEY` | Clé API transactionnelle Brevo |
| `BREVO_SENDER_EMAIL` | Adresse expéditrice configurée et vérifiée dans Brevo |
| `BREVO_SENDER_NAME` | Nom d’expéditeur configuré dans Brevo |
| `MAILER_CALLER_TOKEN` | 32 octets aléatoires encodés en 64 caractères hexadécimaux minuscules, réservés au mailer et aux serveurs appelants autorisés |
| `MAILER_MODE` | `test` par défaut. `production` autorise les modèles métier et refuse le modèle de test |
| `MAILER_TEST_RECIPIENTS` | Adresses de test autorisées, séparées par une virgule. Utiliser une seule adresse approuvée pour l’essai réel |
| `MAILER_TEST_EVENT_ID` | UUID v4 réservé à cet essai |
| `MAILER_TEST_EXPIRES_AT` | Échéance ISO en UTC, suffixée par `Z`. À l’appel, elle doit être dans le futur et à 10 minutes maximum |
| `SUPABASE_URL` | URL de l’API Supabase du même environnement |
| `SUPABASE_SECRET_KEYS` | Dictionnaire des clés serveur fourni par Supabase. Le mailer utilise l’entrée `default` |
| `SUPABASE_SECRET_KEY` ou `SUPABASE_SERVICE_ROLE_KEY` | Solutions de repli pour une clé serveur unique ou le JWT serveur historique |

Supabase injecte ses variables dans le runtime hébergé. Pour un Deno standalone avec une pile locale, renseigner l’URL et une clé serveur de cette pile dans le fichier local ignoré. Une clé publique ou un JWT utilisateur ne permet pas d’accéder au registre. [Secrets injectés par Supabase](https://supabase.com/docs/guides/functions/secrets)

La passerelle a `verify_jwt = false` sur cette seule fonction. L’Edge Function compare le secret dédié fourni via `x-mailer-token` avant de lire le corps. La clé publique, un JWT utilisateur ou une session administrateur ne donnent aucun droit d’envoi. Le jeton doit rester dans le runtime serveur et être traité comme une permission d’appeler le mailer. Une rotation doit être coordonnée avec les serveurs appelants. [Authentification serveur des Edge Functions Supabase](https://supabase.com/docs/guides/functions/auth)

## Modèles

| Modèle | Paramètres requis |
|---|---|
| `test` | `{}` |
| `reservation-confirmed` | `reference`, `pickupLabel`, `returnLabel` |
| `reservation-cancelled` | `reference` |
| `return-reminder` | `reference`, `returnLabel` |
| `pickup-reminder` | `reference`, `pickupLabel` |
| `extension-approved` | `reference`, `returnLabel` |
| `extension-rejected` | `reference` |
| `payment-confirmed` | `reference`, `amountLabel` |

Les libellés de date et de montant sont des chaînes préparées par la fonction métier dans la langue et le fuseau attendus. Les valeurs sont échappées dans le HTML et conservées dans la version texte. La validation refuse les champs inconnus ou absents, les caractères de contrôle et les paramètres de plus de 120 caractères. Le mode test accepte uniquement le modèle `test`.

## Appel depuis une autre Edge Function

Récupérer le destinataire après validation de l’action. Pour une confirmation de réservation, utiliser par exemple `eventKey: "reservation:" + reservation.id`. Pour un paiement, utiliser l’identifiant du paiement. Pour un rappel, inclure le numéro stable du rappel si plusieurs notifications sont prévues. Réutiliser exactement la même clé lors d’une relance. La clé doit contenir au plus 160 caractères parmi les lettres ASCII, les chiffres et `:._/-`, avec un premier caractère alphanumérique. Elle ne contient ni adresse, ni date d’exécution, ni valeur aléatoire générée à chaque tentative.

Le jeton autorise l’appel serveur. La fonction appelante contrôle la propriété de la réservation et l’état du paiement, puis transmet les données fiables de l’application.

```ts
import type { MailRequest } from '../_shared/mailer.ts'

export async function callMailer(endpoint: URL, message: MailRequest) {
  const token = Deno.env.get('MAILER_CALLER_TOKEN')
  if (!token) throw new Error('Jeton du mailer indisponible')

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-mailer-token': token,
    },
    body: JSON.stringify(message),
    redirect: 'error',
    signal: AbortSignal.timeout(16_000),
  })

  return { status: response.status, result: await response.json() }
}

// Construire endpoint avec le SUPABASE_URL de l’équipe, côté serveur.
const supabaseUrl = Deno.env.get('SUPABASE_URL')
if (!supabaseUrl) throw new Error('URL Supabase indisponible')
const endpoint = new URL('/functions/v1/send-email', supabaseUrl)
// Préparer ensuite un MailRequest validé côté métier avant d’appeler callMailer.
```

Le jeton se transmet exclusivement à l’URL interne Supabase configurée côté serveur. Les paramètres du modèle, l’adresse et la valeur du jeton ne doivent pas apparaître dans les journaux.

## Tests et lancement local

Les tests simulent `fetch` et peuvent tourner sans permission réseau, configuration Supabase ni clé Brevo.

```powershell
deno check supabase/functions/send-email/index.ts supabase/functions/reservation-emails/index.ts supabase/functions/tests/mailer_test.ts supabase/functions/tests/send_email_test.ts
deno test supabase/functions/tests
npm run build
npm run lint
git diff --check
```

Si Deno est disponible via npm plutôt que dans le PATH, utiliser `npm exec --yes --package deno -- deno` à la place de `deno`. Pour un essai d’envoi avec le code actuel, utiliser une pile Supabase locale déjà initialisée avec le schéma Baby GO. Appliquer la migration COM06 à cette pile et activer sa politique locale avec le propriétaire de la base. Servir ensuite la fonction avec `supabase functions serve send-email --env-file supabase/functions/.env.mailer`. La pile fournit l’API et les identifiants du registre. Le mode standalone utilise la même API locale si ses variables serveur sont renseignées. Les tests Deno automatisés, eux, n’en ont pas besoin.

### Résultat de l’essai réel

Le **8 décembre 2026**, avant le raccordement PostgreSQL, Brevo a accepté l’unique e-mail autorisé avec un statut `202` et l’identifiant `<202612082109.94026568892.1@smtp-relay.mailin.fr>`. Le destinataire a confirmé la réception dans la boîte de réception Gmail et le bon rendu du HTML et des couleurs Baby GO. Le raccordement au registre est couvert par des tests locaux avec Brevo simulé.

### Procédure pour un nouvel essai après autorisation

1. Obtenir l’autorisation explicite et l’adresse de test. Renseigner les trois valeurs Brevo dans le fichier local ignoré et configurer le mode `test` avec cette seule adresse. Pour générer `MAILER_CALLER_TOKEN` en PowerShell sans l’imprimer, utiliser `node -p "require('node:crypto').randomBytes(32).toString('hex')" | Set-Clipboard`, puis coller le jeton dans le fichier local.
2. Générer un nouveau UUID avec `node -p "require('node:crypto').randomUUID()"` et renseigner `MAILER_TEST_EVENT_ID`. Renseigner une échéance de quelques minutes avec `node -p "new Date(Date.now() + 8 * 60_000).toISOString()"`.
3. Dans un premier terminal, lancer uniquement la fonction sur la boucle locale.

```powershell
deno serve --host 127.0.0.1 --port 8000 --allow-env --allow-net=127.0.0.1:8000,127.0.0.1:54321,api.brevo.com:443 --env-file=supabase/functions/.env.mailer supabase/functions/send-email/index.ts
```

4. Dans un second terminal PowerShell, exécuter une seule fois.

```powershell
@'
const env = process.env
const response = await fetch('http://127.0.0.1:8000/send-email', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-mailer-token': env.MAILER_CALLER_TOKEN,
  },
  body: JSON.stringify({
    recipient: env.MAILER_TEST_RECIPIENTS,
    eventId: env.MAILER_TEST_EVENT_ID,
    template: 'test',
    params: {},
  }),
  signal: AbortSignal.timeout(16_000),
})
console.log({ status: response.status, result: await response.json() })
'@ | node --env-file=supabase/functions/.env.mailer --input-type=module
```

5. Attendre la réception effective dans la boîte de test, puis arrêter le serveur local. `202` et `messageId` prouvent l’acceptation par Brevo. En cas de doute, consulter les journaux transactionnels Brevo et la boîte de réception avant tout nouvel essai. [Journaux Brevo](https://help.brevo.com/hc/en-us/articles/35699922048146-View-and-export-your-event-logs)

## Déploiement Supabase après autorisation

La [migration COM06](../supabase/migrations/20261208213000_com06_mailer_guard.sql) suppose que le schéma Baby GO est déjà installé. Depuis `mon-app`, avec la CLI Supabase 3 et après validation, contrôler la cible et la liste des migrations avant l’application. Si la liste contient un autre fichier ou si l’historique est divergent, arrêter et revoir le plan avec l’équipe. Le fichier historique `seed.sql` ne doit pas être rejoué.

```powershell
$projectRef = 'REMPLACER_PAR_LA_REFERENCE_DU_PROJET'
supabase link --project-ref $projectRef
supabase db push --remote --dry-run
# Vérifier la cible et que seule 20261208213000_com06_mailer_guard.sql est proposée.
supabase db push --remote
```

Le fichier de secrets destiné au déploiement doit contenir `MAILER_MODE=test`, les valeurs Brevo et les valeurs de test approuvées. Les variables `SUPABASE_*` sont injectées sur le projet hébergé. Après validation du déploiement et avec la CLI authentifiée :

```powershell
supabase secrets set --env-file supabase/functions/.env.mailer --project-ref $projectRef
supabase functions deploy send-email --project-ref $projectRef
```

Vérifier que la configuration `[functions.send-email]` de ce dépôt est utilisée. Tant que la politique SQL est désactivée, les envois autorisés échouent avec `503`. Pour une activation ultérieure approuvée, le propriétaire de la base exécute la commande suivante sur l’environnement visé. Utiliser `enabled = false` pour suspendre les nouvelles admissions.

```sql
update private.mailer_guard_policy set enabled = true where singleton;
```

Après la validation séparée du passage en production et la préparation des appelants, définir le mode avec `supabase secrets set MAILER_MODE=production --project-ref $projectRef`. Les envois métier exigent alors à la fois la politique SQL active et le mode de production. [CLI Supabase 3](https://supabase.com/changelog/supabase-cli-v3) · [Déploiement Edge Functions](https://supabase.com/docs/guides/functions/deploy)

## Protection et statut des envois

- **Accès** : `POST` et un jeton serveur dédié. Corps JSON limité à 4 096 octets, même sans `Content-Length`. Une liste fermée de modèles et de champs bloque les contenus libres sur HTTP.
- **Test** : une tentative utilise un UUID fixé par l’environnement, réservé au modèle de test et aux adresses autorisées. La fenêtre de 10 minutes tient sous la durée d’idempotence indiquée par Brevo. Le rejeu du même UUID a été vérifié avec un fournisseur simulé. Utiliser un nouvel UUID uniquement pour un nouvel essai autorisé.
- **Production** : réservée aux appels serveur utilisant un modèle métier. La politique de la migration est désactivée au départ et le mode applicatif reste `test` par défaut.
- **Diagnostic** : le transport s’arrête après huit secondes et ne relance pas automatiquement. Les réponses et journaux ne divulguent ni clé, ni adresse, ni contenu, ni réponse brute du fournisseur. Un envoi accepté peut ensuite être rejeté par le serveur de réception ou filtré.

| HTTP | Signification |
|---|---|
| `202` | Accepté par Brevo, avec `messageId`. `outcomeRecorded: false` indique que l’écriture du résultat a échoué et que la réservation protège encore l’UUID |
| `400`, `413`, `415` | Données invalides, corps trop volumineux ou format incorrect |
| `401`, `403` | Jeton refusé ou modèle, UUID ou destinataire interdit par le mode actif |
| `405` | Méthode autre que `POST` |
| `409` | UUID déjà utilisé. Ne pas renouveler automatiquement l’identifiant |
| `429` | Quota SQL atteint. Une future tentative peut réutiliser la même clé métier |
| `502` | Rejet, indisponibilité ou réponse inattendue de Brevo |
| `503` | Configuration ou fenêtre de test indisponible, registre indisponible ou politique désactivée |
| `504` | Délai Brevo dépassé. La livraison reste incertaine |

## Registre persistant et conservation

La [migration COM06](../supabase/migrations/20261208213000_com06_mailer_guard.sql) fixe les seuils initiaux à **5 tentatives admises par minute glissante** et **50 par période glissante de 24 heures**, globalement pour les deux modes. Le propriétaire de la base peut modifier `max_attempts_per_minute` et `max_attempts_per_24h`. Une tentative reste comptée indépendamment du résultat Brevo. Une demande refusée ou un doublon ne consomme pas de quota.

1. L’Edge Function authentifie l’appel et valide le message. Avant Brevo, elle appelle `com06_reserve_mail_send` et poursuit seulement après la réponse `reserved` de la transaction RPC.
2. PostgreSQL sérialise les admissions sur une ligne privée commune. La transaction contrôle l’UUID, compte les tentatives récentes et réserve l’événement. Une demande en doublon renvoie `duplicate` à mapper vers `409`. Le quota renvoie `rate_limited` à mapper vers `429`. Une politique désactivée, une erreur RPC ou une réponse incertaine renvoie `503` et bloque le passage à Brevo. [Transactions PostgreSQL](https://www.postgresql.org/docs/17/transaction-iso.html)
3. Le mailer utilise l’UUID existant chez Brevo et appelle `com06_record_mail_outcome` pour enregistrer l’acceptation et son identifiant, un rejet explicite ou un résultat incertain. Un délai dépassé, une panne fournisseur ou une interruption laisse l’UUID consommé. En cas d’interruption entre l’appel fournisseur et l’écriture du résultat, l’état reste `reserved`. Vérifier alors les journaux Brevo avant de décider d’une action manuelle.

Le schéma privé conserve l’UUID, les horodatages, l’état et l’identifiant Brevo lorsqu’il est disponible. L’adresse, l’objet et le corps restent hors du registre. La RPC `com06_archive_mail_outcomes()` efface la date de clôture et l’identifiant Brevo des envois terminés depuis 90 jours révolus, par lots de 1 000 maximum. Elle conserve l’UUID, l’heure d’admission et l’état `archived`, ce qui bloque toujours les rejeux. Les réservations restées ouvertes sont préservées pour diagnostic. Aucun nettoyage automatique n’est planifié. Un opérateur autorisé peut appeler la RPC depuis le backend avec le rôle serveur, jusqu’à obtenir zéro.

Les trois RPC sont réservées au rôle `service_role` et exécutées par leur propriétaire de confiance avec un `search_path` vide. La clé serveur reste dans le runtime Edge. Les tables privées utilisent la RLS sans accès direct accordé à `anon`, `authenticated` ou `service_role`. Si le processus s’interrompt après la réservation, le système peut laisser un message non envoyé. L’UUID reste consommé pour éviter un doublon. [Fonctions PostgreSQL et privilèges](https://www.postgresql.org/docs/17/sql-createfunction.html)

## E-mails de réservation (COM01, COM02)

La fonction `reservation-emails` prépare les messages métier et les transmet à `send-email`. Elle ne contacte jamais Brevo directement. Le frontend ne connaît aucun jeton : il appelle la fonction avec la session de la famille.

| Appel | Authentification | Effet |
|---|---|---|
| `POST {reservationId, kind: "confirmed"}` | JWT de la famille | Lit la réservation via `get_my_reservation` avec ce JWT, ce qui contrôle la propriété. Exige le statut `pending` ou `confirmed`. Envoie `reservation-confirmed` avec la clé `reservation-confirmed:<id>:<retrait en secondes>`. Une modification des dates produit donc une nouvelle confirmation. |
| `POST {reservationId, kind: "cancelled"}` | JWT de la famille | Exige le statut `cancelled`. Envoie `reservation-cancelled` avec la clé `reservation-cancelled:<id>`. |
| `POST {extensionId, kind: "extension"}` | JWT d’un administrateur | Lit `extension_decision_mail`, qui refuse tout non-admin et renvoie l’adresse de la famille. N’envoie que pour une demande acceptée (`extension-approved`, nouveau retour) ou refusée (`extension-rejected`). Clé : `extension-<issue>:<id>`. |
| `POST` sans corps, en-tête `x-mailer-token` | Jeton serveur du mailer | Lit `reservation_reminders_due()` avec la clé serveur. Envoie `pickup-reminder` pour les retraits confirmés et `return-reminder` pour les locations en cours dont l’échéance tombe dans les 24 heures. La clé `<type>-reminder:<id>:<échéance>` empêche un second rappel pour la même échéance. Réponse `200`, ou `207` si au moins un envoi a échoué. |

Un doublon renvoyé par le registre compte comme un succès. Le destinataire est l’adresse du compte Supabase de la famille, jamais une valeur fournie par le navigateur. La RPC `reservation_reminders_due()` est réservée à `service_role`.

La passerelle a `verify_jwt = false` sur cette fonction, car le planificateur s’authentifie par le jeton du mailer. Le contrôle du JWT de la famille est fait par Supabase Auth (`/auth/v1/user`) et par la RLS de `get_my_reservation`.

En mode `test`, le mailer refuse tout modèle autre que `test`. Les appels du frontend échouent donc sans envoi et sans bloquer la réservation. Aucun e-mail métier ne part avant le passage du mailer en mode `production`.

### Planification des rappels

La migration `20261217170000_reservation_reminders_schedule.sql` crée la tâche `pg_cron` `babygo-reservation-reminders`, exécutée à la minute 5 de chaque heure. Elle appelle `private.call_reservation_reminders()`, qui lit deux secrets Vault et envoie un `POST` avec `pg_net`. Sans ces secrets, la tâche ne fait rien.

Activation, par un responsable, après le déploiement de la fonction :

```sql
select vault.create_secret('https://<projet>.supabase.co/functions/v1/reservation-emails', 'reservation_emails_url');
select vault.create_secret('<même valeur que MAILER_CALLER_TOKEN>', 'mailer_caller_token');
```

Pour suspendre la tâche : `select cron.unschedule('babygo-reservation-reminders');`. Les réponses HTTP sont visibles dans `net._http_response`.

### À valider avant l’activation

- Appliquer les migrations `20261217150000` à `20261217170000` et déployer la fonction.
- Confirmer la fenêtre de 24 heures, la fréquence horaire et le contenu des messages.

Les tests `supabase/functions/tests/reservation_emails_test.ts`, `tests/reservation-reminders.sql` et `tests/extension-mail-schedule.sql` couvrent ces cas sans réseau ni envoi réel.
