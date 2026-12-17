# Finalisation Baby GO — état de la branche `raphmagic`

État au 17 décembre 2026, sur la base de `dev` (3ac1330, PR #29 incluse). **Rien n’est commité, poussé ni déployé.** Aucune migration n’a été appliquée sur le projet Supabase distant.

Tous les tests ont tourné sur une pile Supabase locale isolée, avec des données fictives : comptes `@example.invalid`, références `BG-FICTIF-*`. Ces données sont annulées en fin de test ou supprimées. Aucun e-mail réel n’a été envoyé.

Légende des statuts :

- ✅ implémenté et vérifié par un test automatisé ou dans le navigateur ;
- 🟡 implémenté et vérifié, mais une valeur métier reste à confirmer (§5) ;
- ⏳ hors de cette branche.

## 1. Matrice des tickets

Les propriétaires sont ceux du tableau Trello (export du 17/12). Le tableau n’a pas été modifié.

### Données, sécurité et accès

| Ticket | Trello | Statut | Ce qui est en place | Preuve |
|---|---|---|---|---|
| DATA01, DATA02 | Raphaël | ✅ | Schéma et RLS conservés | Contrôle DATA04 |
| DATA03 | Laetitia | ✅ | Non modifié dans cette branche | — |
| DATA04 | Raphaël | ✅ | Le contrôle global refuse toute table publique sans RLS, tout DELETE ou TRUNCATE via l’API et toute lecture anonyme hors catalogue. Les nouvelles tables et fonctions ont des droits explicites | `20261210150000_…`, `tests/data04-*.sql` |
| AUTH01 | Yuliia | ✅ | **Correctif :** avec la confirmation par e-mail, le prénom et le nom n’étaient jamais enregistrés et l’agence voyait « Sans nom ». Le trigger les reprend désormais de l’inscription, sans jamais en reprendre le rôle | `20261217180000_…`, `tests/profile-names.sql` |
| AUTH02 | Yuliia | ✅ | Administration réservée à l’agence. Une famille connectée voit « Accès réservé » | `docs/AUTH02-tests-acces.sql` : 31/31, navigateur |
| CLIENT01 | Yuliia | ✅ | « Mon compte » : réservations réelles, compteurs, état non connecté | Navigateur |

### Accueil, catalogue et visuels

| Ticket | Trello | Statut | Ce qui est en place | Preuve |
|---|---|---|---|---|
| ACCUEIL01, ACCUEIL02 | Raphaël | ✅ | Les retours du document `Accueil_toFix` sont appliqués (§8) | Captures en 390 et 1440 px |
| ACCUEIL03 | Bryan | ✅ | Sélection de 4 produits réels. Dates transmises au catalogue. Disponibilité. États de chargement, d’erreur et de vide | Navigateur |
| ACCUEIL04 | — | ✅ | FAQ d’accueil reprise de `faqData` | Navigateur |
| CAT01 à CAT04 | Robin, Raphaël | ✅ | Catalogue réel : filtres, tri, pagination. Fiche produit complète | Navigateur |
| CAT05 | Raphaël | ✅ | Seuls les avis publiés sont affichés. Aucun avis inventé | `tests/cat05-reviews.sql` |
| IMA-01 | Raphaël | ✅ | Ordre des images : principale, puis `sort_order`. Mention « Visuels illustratifs » | `catalogueService.ts` |
| PRIX02 | Tawfik | ✅ | « 6,50 € / jour » ou « Tarif indisponible », jamais « 0 € » | Navigateur |
| PRIX03 | Robin | 🟡 | Tarif × durée = total. Actualisé à chaque changement de dates, revérifié par le serveur. Mention « TVA comprise », car un prix affiché à un particulier est TTC et la base n’ajoute aucune taxe | Navigateur (13,00 € → 19,50 € après modification) |
| PRIX01 | Tawfik | 🟡 | Tarif au jour, comme les produits de la base. Terminé dans Trello : confirmer qu’aucun tarif mensuel n’est attendu | — |

### Parcours famille

| Ticket | Trello | Statut | Ce qui est en place | Preuve |
|---|---|---|---|---|
| RESA01 à RESA04 | Bryan | ✅ | Devis serveur, réservation atomique avec acceptation des CGV, total revérifié et verrou anti-surbooking | `tests/family-reservations.sql`, navigateur (BG-19) |
| TEST01 | Bryan, Tawfik | ✅ | Deux réservations simultanées du dernier exemplaire : une seule passe | `tests/concurrence-dernier-exemplaire.sh` |
| RESA05 à RESA07 | Bryan | 🟡 | Modification des dates, annulation, prolongation (30 jours maximum, validée par l’agence) et changement d’article, testés dans le navigateur. **Correctif :** la sélection de la modale de changement d’article se réinitialisait à chaque rendu. Les délais sont à confirmer (§5) | Navigateur, `tests/family-reservations.sql` |
| PRIX04, PRIX05 | Yuliia | ✅ | Codes promotionnels vérifiés en base, gérés dans `/admin/promotions` | `tests/family-reservations.sql` |

### Administration

| Ticket | Trello | Statut | Ce qui est en place | Preuve |
|---|---|---|---|---|
| AGENCE01 à AGENCE04 | Yuliia, Robin | ✅ | Tableau de bord, calendrier, `/admin/reservations` : prolongation, caution, retrait, retour | Navigateur (BG-19 de bout en bout) |
| STOCK01 à STOCK05 | Robin | ✅ | États des exemplaires modifiés uniquement par fonctions serveur | `tests/agence-operations.sql`, navigateur |
| SUIVI01 à SUIVI03 | Robin | ✅ | Clients, journal des opérations (11 événements tracés sur le parcours de démonstration), statistiques (« 1 location · 4 jours ») | Navigateur |
| LOG01 | Bryan | ✅ | Les écrans lisent les réservations et leurs statuts réels | Navigateur |
| LOG02 | Bryan | ✅ | Bloc « Déclaration de retour » : observations, confirmation du retour et bon de retour | Navigateur |
| LOG03 | Bryan | ✅ | Photos au retour (`PhotosRetour.tsx`) | `tests/agence-operations.sql` |
| LOG04 | Tawfik | ✅ | Bons de départ et de retour validés par l’agence puis par la famille | Navigateur |
| INCIDENT01 à INCIDENT03 | Tawfik | ✅ | Incidents, pénalités simulées, caution simulée | `tests/agence-operations.sql`, navigateur |

Les messages d’erreur de la base rédigés sans accents (« trop anticipee »…) sont traduits en français correct pour l’agence. Le parcours d’administration est chargé à la demande : le bundle public passe sous 500 kB.

### Communication

| Ticket | Trello | Statut | Ce qui est en place | Preuve |
|---|---|---|---|---|
| COM06 | Raphaël | ✅ | Mailer Brevo idempotent, mode test limité au modèle `test` | 27 tests Deno |
| COM01 | Laetitia | ✅ | Confirmation et annulation déclenchées par la famille. Acceptation ou refus d’une prolongation par l’agence. L’agence n’a pas d’action d’annulation : aucun e-mail n’est prévu pour ce cas | `reservation_emails_test.ts`, `tests/extension-mail-schedule.sql` |
| COM02 | Laetitia | 🟡 | Rappels de retrait et de retour à 24 h. Tâche `pg_cron` horaire, **inactive tant que les deux secrets Vault ne sont pas créés** (§6) | `tests/reservation-reminders.sql`, `tests/extension-mail-schedule.sql` |
| COM03 | Laetitia | ✅ | Messagerie famille ↔ agence, limitée à 30 messages par heure, journalisée sans le contenu | `tests/communication.sql`, navigateur |
| COM04 | Yuliia | ✅ | Newsletter (PR #29), non dupliquée | 24/24 |
| COM05 | Robin | ✅ | Carte Trello : « préparer et tester ». Brouillons réservés à l’agence et bouton « Tester le rendu », sans envoi | `tests/communication.sql`, navigateur |

### Informations, déploiement et finalisation

| Ticket | Trello | Statut | Ce qui est en place | Preuve |
|---|---|---|---|---|
| INFO01 à INFO04 | divers | ✅ | FAQ, « Comment ça marche », « Hygiène et sécurité » | Navigateur |
| TECH02 | Bryan | ⏳ | Guide dans la branche `docs/TECH02-installation` (fork Bryant300), à fusionner. Non dupliqué ici | — |
| DEPLOY01 | Tawfik | 🟡 | `vercel.json` prêt. Variables à définir (§6) | — |
| FINAL01 à FINAL04 | Bryan, Tawfik | 🟡 | Ce document et le scénario du §7. Reste la recette en préproduction | — |

## 2. Tests exécutés

| Vérification | Résultat |
|---|---|
| `npm run build` | OK, sans avertissement. Bundle public de 434 kB, administration chargée à la demande |
| `npm run lint` | 0 erreur, 0 avertissement |
| `git diff --check` | OK |
| Deno : `deno check` et `deno test supabase/functions/tests` | 27/27 |
| `tests/*.sql`, 10 fichiers sur une base locale | Tous OK |
| `docs/AUTH02-tests-acces.sql` | 31/31 |
| `docs/COM04-tests-newsletter.sql` | 24/24 |
| Contrôle de sécurité global DATA04 | OK, toutes migrations appliquées |
| `tests/concurrence-dernier-exemplaire.sh` | Une seule réservation acceptée |
| **Navigateur, famille** | Réservation BG-19, modification des dates, changement d’article, prolongation, messagerie, validation des bons |
| **Navigateur, agence** | Prolongation acceptée, caution, retrait, retour, journal, statistiques, messages, brouillon de newsletter. Accès refusé à une famille |
| **Responsive** | 19 pages à 320, 390, 768, 1024 et 1440 px en émulation exacte : aucun débordement horizontal, aucune erreur de console |

Le navigateur a été piloté par Chrome DevTools sur Vite branché sur la base locale. Les comptes fictifs ont été supprimés ensuite.

**Non testé :**

- envoi réel d’un e-mail (interdit pendant les tests) ;
- appel de la tâche `pg_cron` vers une fonction déployée ;
- déploiement Vercel ;
- lecteurs d’écran ;
- photos du stockage, absentes en local (« Photo indisponible »).

Pour les tests SQL, utiliser une base **locale** uniquement. `tests/data04-calendar-options.sql` utilise `\ir` : le lancer avec `psql -f` depuis un dossier contenant aussi `supabase/migrations`.

## 3. Migrations préparées (non appliquées à distance)

À appliquer dans cet ordre, après sauvegarde, sur une préproduction d’abord.

| Migration | Contenu |
|---|---|
| `20261217110000_com04_newsletter.sql` | PR #29 : vérifier si elle est déjà appliquée |
| `20261217120000_family_reservations.sql` | Devis, réservation, modification, annulation, changement d’article, promotions, verrous |
| `20261217130000_agence_operations.sql` | Journal, bons, incidents, remise, statistiques |
| `20261217140000_communication.sql` | Messagerie et brouillons de newsletter |
| `20261217150000_reservation_reminders.sql` | Sélection des rappels (`service_role` uniquement) |
| `20261217160000_extension_decision_mail.sql` | Contexte de l’e-mail de décision, réservé à l’agence |
| `20261217170000_reservation_reminders_schedule.sql` | Active `pg_net` et `pg_cron`, tâche horaire inerte sans secrets |
| `20261217180000_profile_names_from_signup.sql` | Noms repris à l’inscription. **Complète aussi les noms vides des profils existants** à partir des données d’inscription, sans rien écraser |

Après chaque migration, relancer `20261210150000_data04_public_security_checks_no_delete.sql`.

## 4. Conflits d’assignation

Aucune branche concurrente n’existe. Une partie du code touche cependant des tickets assignés à d’autres membres, qui doivent le relire :

- **Laetitia :** COM01, COM02, COM03 ;
- **Robin :** COM05, PRIX03, SUIVI, AGENCE02 (voir aussi `docs/DATA04.md`) ;
- **Tawfik :** INCIDENT, LOG04, PRIX01, PRIX02 ;
- **Yuliia :** AUTH01 (correctif des noms), PRIX04, PRIX05 ;
- **Bryan :** RESA05 à RESA07, LOG01 à LOG03, TECH02 (fusionner sa branche, ne pas recréer le guide).

## 5. Valeurs métier à confirmer

Ces valeurs sont en place et fonctionnent. Il suffit de les confirmer ou de les corriger.

1. **Caution :** 300 € par an, comme l’annonce déjà l’accueil.
2. **Tarif :** au jour. Prix affichés TVA comprise.
3. **Délais :**
   - changement d’article jusqu’à 48 h avant le retrait ;
   - prolongation de 30 jours maximum ;
   - la carte RESA05 demande de fixer le délai limite de modification et d’annulation.
4. **Messagerie :** 30 messages par heure et par auteur.
5. **Rappels :** envoyés 24 h avant, vérification toutes les heures.
6. **Titre de l’accueil :** les couleurs demandées (`#F2925E`, `#A2C4C4`, `#E9B172`, `#CBCF83`, `#F4B36E`, `#EC735D`) ont un contraste de 1,6 à 2,9:1 sur fond blanc. Le seuil WCAG pour un grand titre est de 3:1. Appliquées telles quelles : à valider ou à foncer légèrement.
7. **Pied de page :** l’adresse `bonjour@petitdragon.be` ne correspond pas au nom Baby GO.

## 6. Avant le déploiement

1. Relire le diff, commiter sur `raphmagic` et ouvrir une PR vers `dev`. Ces actions demandent l’autorisation du responsable.
2. Fusionner TECH02.
3. Sauvegarder la base distante, puis appliquer les migrations du §3. Jamais de `supabase db reset` à distance.
4. Déployer `send-email` et `reservation-emails`. Définir les secrets côté Supabase uniquement : `BREVO_*`, `MAILER_CALLER_TOKEN`, `MAILER_MODE`. Voir `docs/mailer.md`.
5. **Activer les rappels :** dans Vault, créer `reservation_emails_url` (URL de la fonction) et `mailer_caller_token` (même valeur que le secret de la fonction).
6. Sur Vercel, définir uniquement `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (clé publique).
7. Passer le mailer en mode `production` après un essai autorisé.
8. Dérouler le scénario du §7 en préproduction.

## 7. Scénario de démonstration

Utiliser uniquement des comptes fictifs : une famille et l’admin de `docs/AUTH01-admin-fictif.sql`. Les mots de passe sont transmis hors Git. Ce scénario a été déroulé en local le 17/12.

1. **Accueil :** choisir des dates. « Voir tout le catalogue » conserve les dates.
2. **Fiche produit :** disponibilité (« 4 exemplaires disponibles »), devis « 1 × 6,50 € × 2 jours = 13,00 € », TVA comprise.
3. **Réservation :** accepter les CGV, réserver, noter la référence `BG-…`.
4. **Mon compte :**
   - ouvrir le détail ;
   - modifier les dates : le total est recalculé par le serveur ;
   - demander une prolongation ;
   - écrire à l’agence dans « Messages ».
5. **Agence, `/admin/reservations` :**
   - accepter la prolongation ;
   - simuler la caution ;
   - confirmer le retrait, possible seulement à partir de l’heure prévue ;
   - la famille valide le bon de départ ;
   - déclarer le retour ;
   - la famille valide le bon de retour.
6. **Suivi :** `/admin/statistiques` (journal et compteurs), `/admin/messages`, `/admin/newsletter` (brouillon et « Tester le rendu »), `/stock`.
7. **Concurrence :** expliquer TEST01.
8. **Sécurité :** une famille qui ouvre `/admin` voit « Accès réservé ».

## 8. Retours `Accueil_toFix` appliqués

| Demande | Réalisation |
|---|---|
| Favicon `fav.svg` | `public/favicon-babygo.svg`, déclaré dans `index.html` |
| Frise verte du haut | Redessinée en CSS. Elle couvre toute la largeur, sans coins coupés ni espaces blancs. L’image `header-frise.svg` n’est plus utilisée |
| Cadre noir du lien actif | Supprimé. Le focus clavier reste visible par le soulignement orange et un fond léger |
| Photo principale | `hero_img.png` convertie en WebP 1100 px : 116 Ko au lieu de 2,5 Mo |
| « Catégories » | Devient « Catalogue » |
| Couleurs du H1 | Appliquées mot par mot (voir la réserve de contraste au §5) |
| Étapes 1 à 4 | Pastilles `#2E7D5B`, `#5FA37F`, `#8FC4A0`, `#C5E3B0`. Chiffre en blanc ou vert foncé selon le contraste |
| « Simplicité bruxelloise » | Fond `#D3E6C3` |
| Jouet de la section avis | `toy.svg` |
| « Exemples de témoignages de la maquette » | Déjà absent. La section affiche les **vrais** avis publiés (CAT05) et non plus les témoignages inventés de la maquette, qui citaient d’ailleurs une autre marque. Supprimer seulement la mention aurait présenté ces faux avis comme authentiques |

## 9. Fichiers de cette branche

**Nouveaux :**

- **Administration :** `src/features/admin/components/` :
  - `ActionsLocation`, `BonsLocation`, `GestionPromotions`, `GestionReservations` ;
  - `PhotosRetour`, `StatistiquesLocations` ;
  - `operations.ts`, `useDonneesAgence.ts`, `Operations.css`.
- **Catalogue :** `dailyPrice.ts`, `useCatalogue.ts`.
- **Communication et informations :** `src/features/communication/`, `src/features/informations/pages/`.
- **Supabase :** `supabase/functions/reservation-emails/`, ses tests, sept migrations (`20261217120000` à `20261217180000`).
- **Tests :** `tests/*.sql` et `tests/concurrence-dernier-exemplaire.sh`.
- **Assets :** `public/favicon-babygo.svg`, `src/assets/images/accueil-hero-famille.webp`, `src/assets/icons/accueil-jouet-avis.svg`.
- **Documentation :** ce document.

**Modifiés :** voir `git diff --stat`, notamment :

- accueil, catalogue, espace client et modales ;
- `reservationService.ts`, `App.tsx`, `Header.tsx`, `PublicLayout.css`, `index.html` ;
- mailer : modèles `pickup-reminder`, `extension-approved`, `extension-rejected` ;
- `docs/mailer.md`, `docs/DATA04.md`, `README.md`.

**Non supprimés :** les anciens visuels `accueil-hero.png`, `accueil-mobile-bebe.svg` et `header-frise.svg` ne sont plus utilisés, mais ont été conservés. Le fichier parasite `D:/Projet-BaybyGo/tream` n’a pas été touché.
