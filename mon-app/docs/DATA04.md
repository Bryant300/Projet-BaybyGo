# DATA04 — Audit des migrations Supabase Baby GO

## Clôture locale sur `f7944b5` — déploiement distant en attente

Le 11 décembre 2026, `raphmagic` et `upstream/dev` pointent sur `f7944b5`, avec un écart Git de `0 0`. Les PR #17 et #18 sont fusionnées. Les 12 migrations fusionnées conservées dans la chaîne correspondent aux fichiers déjà testés après normalisation des fins de ligne. Le nouveau contrôle porte le total à 13 migrations actives.

Le contrôle ciblé en lecture seule sur BabyGo (`yzaxxenwcytklojbhhvn`) confirme l’absence de `20261210103000` et `20261210150000` du journal distant. Le dernier audit complet avait recensé uniquement COM06 (`20261208213000`). Les audits complets et les sauvegardes du 10 décembre restent les références de cette clôture. Les commandes d’écriture restent soumises à autorisation explicite. [PR #17](https://github.com/Tawfik00/Projet-BaybyGo/pull/17/files) · [PR #18](https://github.com/Tawfik00/Projet-BaybyGo/pull/18/files)

Depuis le relevé précédent, les empreintes ont changé sur `public.calendar_notes`, `public.reservations` et quatre tables Auth (`auth.users`, `auth.sessions`, `auth.refresh_tokens`, `auth.mfa_amr_claims`). La nouvelle sauvegarde PostgreSQL chiffrée, réalisée le 10 décembre 2026 à 16 h 41 en Belgique, a été restaurée sur PostgreSQL 17.12 sans réseau. Les 54 empreintes de données de la restauration correspondent au nouveau relevé, y compris les 27 tables Auth. L’historique et les contrôles du calendrier restauré concordent avec BabyGo. Les métadonnées Storage et les 68 objets de la sauvegarde séparée ont également été revalidés, par leurs versions, les en-têtes HTTPS et les SHA-256 déchiffrés.

| Version | Preuve relue et décision avant exécution |
| --- | --- |
| `20261208090000` · Socle | Le DDL a la même empreinte que le fichier testé. Les objets communs correspondent, y compris le déclencheur `auth.users → private.handle_new_user()`, son activation et le propriétaire de la fonction. Les droits d’ajout de stock et le parenthésage équivalent de `payments_provider_check` restent documentés. Les quatre ACL privées ci-dessous nécessitent une décision explicite avant inscription. Le DDL historique reste à écarter sur une base peuplée. |
| `20261208213000` · COM06 | Définition, objets et ACL concordants. Conserver l’inscription existante, sans rejeu. |
| `20261209120000` · STOCK04 | Les deux RPC restent absentes. Exécuter seule après levée de la suspension. |
| `20261209173000` · AUTH02 | Fonction, déclencheur et ACL concordent. Candidate à l’inscription seule, après levée de la suspension. |
| `20261209200000` · AGENCE02 | La PR #17 fusionnée modifie ce fichier sous le même horodatage. L’ancienne définition avec `DELETE`, blob `c01d211`, a été observée sur BabyGo avant le correctif. La définition fusionnée, blob `156eed0`, crée directement `is_active` et omet `DELETE`. Faire valider avec Robin le SQL qui servira de référence pour l’historique. La proposition conserve la provenance du fichier original et traite `20261209220000` séparément. Aucune inscription ni réécriture automatique. |
| `20261209203000` · CLIENT01 | La définition au pluriel `get_my_reservations()` et le propriétaire `postgres` concordent. Sur la base neuve de test, `service_role` hérite d’`EXECUTE`. Le distant ne l’accorde qu’à `postgres` et `authenticated`. Préserver l’ACL distante et faire valider l’écart d’environnement avant l’inscription seule. |
| `20261209210000` · SUIVI01 | Définition, propriétaire, chemin de recherche et mode privilégié concordants. Même écart d’`EXECUTE` de `service_role` qu’avec CLIENT01. Faire valider les ACL exactes de BabyGo avant inscription seule. |
| `20261209220000` · AGENCE02 sans DELETE | Le rejeu exact après le fichier historique reproduit 25 des 26 entrées du calendrier. Le droit `UPDATE` sur `is_active`, les trois politiques, le type et le défaut de la colonne concordent. Le seul écart dans ce rejeu est `SELECT`, `INSERT`, `UPDATE` et `DELETE` de `service_role`, présents sur la pile neuve et absents sur BabyGo. Avec le fichier fusionné, `is_active` est aussi placée avant `created_by`. Valider la provenance et ces écarts avec Robin avant inscription sans rejeu. |
| `20261210090000` · CAT05 | Table, rôle de lecture et deux RPC encore absents. Exécuter seule après levée de la suspension. |
| `20261210101000` · DATA04 ACL | Version identique à celle testée. Appliquer seule après levée de la suspension, puis vérifier les privilèges effectifs d’une table créée sur une copie isolée. |
| `20261210102000` · DATA04 stock | Version identique à celle testée. La politique admin et les deux droits d’insertion relevés sur BabyGo restent présents. La migration les contrôle. Appliquer seule lorsque le plan est validé. |
| `20261210103000` · DATA04 contrôle avec exception, archivé | Ce contrôle échoue après AGENCE02 sans DELETE. Absent du journal BabyGo et retiré de la chaîne active. L’original est archivé à l’identique. Aucune inscription et aucun rejeu sur BabyGo. |
| `20261210143000` · Détail de réservation | PR #18 fusionnée, blob `1557e9691e469b96d03467b8330e489a0fd42234`. La définition, le commentaire, la signature, le propriétaire `postgres`, `STABLE SECURITY DEFINER` et le `search_path` vide sont identiques à BabyGo. Le droit `EXECUTE` de `service_role`, hérité dans la pile neuve, est absent sur BabyGo. Après validation des ACL, inscrire la version sans rejouer le SQL. |
| `20261210150000` · Contrôle DATA04 sans DELETE, actif localement | Interdit `DELETE` et `TRUNCATE` aux rôles API publics sur les relations de `public`. Vérifie `is_active`, les droits `UPDATE` limités à quatre colonnes, l’unique politique `UPDATE` admin et l’absence de politique `DELETE` sur les notes. Absent du journal BabyGo. Appliquer seul en dernier lorsque le déploiement est autorisé. |

Les quatre permissions privées supplémentaires sont `PUBLIC EXECUTE` sur `private.update_product_timestamp()`, `private.update_product_unit_timestamp()`, `private.update_profile_timestamp()` et `private.update_reservation_timestamp()`. `anon`, `authenticated` et `service_role` n’ont pas `USAGE` sur `private`. Chaque fonction est détenue par `postgres` et a un seul déclencheur identifié, sur `products`, `product_units`, `profiles` et `reservations` respectivement. Aucun autre dépendant enregistré ni appel SQL direct dans les routines applicatives inspectées n’a été trouvé. Les quatre déclencheurs ont fonctionné sur les deux piles sans le droit `PUBLIC EXECUTE`. La création d’un déclencheur requiert `EXECUTE` sur sa fonction et le propriétaire `postgres` conserve ce droit. L’ACL de `private.update_calendar_note_timestamp()` concorde. Le plan conserve les ACL en place. Toute révocation éventuelle reste une décision additive distincte après revue des clients et tâches externes. [Privilèges PostgreSQL pour les déclencheurs](https://www.postgresql.org/docs/17/sql-createtrigger.html)

La PR #18 identifie la source de `public.get_my_reservation(uuid)`. La fonction exige à la fois l’identifiant demandé et une réservation appartenant à `auth.uid()`. Sur les deux piles, chaque famille fictive a reçu sa réservation, ses articles, son paiement et sa caution. La réservation de l’autre famille et un identifiant inconnu ont renvoyé le même `NULL`. Un appel sans identité a renvoyé `NULL` et un visiteur a reçu un refus d’exécution. Le JSON ne contenait ni identifiant utilisateur, ni numéro d’inventaire, ni référence prestataire du paiement.

Les appels applicatifs inspectés au détail, à la liste CLIENT01, à SUIVI01 et au calendrier utilisent une session `authenticated`. Aucun appel identifié à ces objets depuis les routines SQL, l’Edge Function ou les clients inspectés n’utilise `service_role`. Le test reproduit en transaction locale l’absence des trois droits `EXECUTE` et des quatre droits de table du calendrier pour `service_role`. Les parcours famille et admin passent et `service_role` conserve l’accès à `com06_reserve_mail_send(uuid)`, utilisé par le mailer. Les droits des rôles propriétaires et les paramètres par défaut des futures fonctions restent hors des opérations de réconciliation proposées. [Privilèges par défaut PostgreSQL](https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html)

La PR #17 adapte la lecture de Robin pour filtrer les notes actives et remplace `.delete()` par `.update({ is_active: false })`. Son correctif additif place `is_active` à la fin de la table, comme sur BabyGo. Le fichier historique modifié dans la PR place la colonne avant `created_by` sur une base neuve. Le contrôle final cible les colonnes par nom et accepte ces deux ordres. Aucun fichier de Robin ou de Yuliia n’a été modifié dans ce correctif.

Sur la copie de test, deux notes déjà présentes sont restées actives après l’ajout de la colonne. L’admin a pu désactiver une note, la famille n’a modifié aucune ligne et le visiteur a reçu un refus. Le `DELETE` direct a échoué pour les trois profils. Le rejeu du correctif après désactivation a conservé l’empreinte des deux notes. Le nouveau contrôle a passé les vérifications sur cette copie et sur la restauration réelle. Des transactions annulées ont confirmé qu’il rejette `DELETE`, un droit `UPDATE` hors périmètre et une politique concurrente. Le contrôle publié avec exception a échoué sur la copie après passage à `is_active`. [Contrôle DATA04 sans DELETE](../supabase/migrations/20261210150000_data04_public_security_checks_no_delete.sql)

Supabase CLI 3.5.0 a appliqué **13 migrations**, puis le seed, dans deux piles PostgreSQL isolées. La première conserve AGENCE02 historique et applique le correctif additif. La seconde rejoue les deux fichiers de la PR #17 tels que proposés. Les deux incluent le fichier exact de la PR #18 puis `20261210150000`. Le test d’isolation des réservations et des ACL a réussi sur chacune. La séquence qui conserve le fichier historique reste la référence pour documenter BabyGo.

### Archivage et activation locale

`20261210103000` a été déplacée hors de `supabase/migrations/` après le contrôle du journal BabyGo. L’archive correspond octet pour octet au blob Git publié `baf9b8a15e9547346b3861a6cbf702268fd6ceff`, avec le SHA-256 `6de37ede8758d7ffbb4a3272e82daffdaad6b498671158fefd7bed7d4848c298`. `20261210150000` est la dernière des 13 migrations actives, après `20261210143000`. Si un autre environnement partagé a déjà enregistré `20261210103000`, traiter ce journal séparément avant d’y appliquer la chaîne finale. [Archive du contrôle avec exception](../supabase/data04/retired/20261210103000_data04_public_security_checks.sql)

La vérification de clôture a démarré une base vierge isolée avec Supabase CLI 3.5.0. Les 13 versions actives et le seed ont été chargés. Le test du calendrier passe pour la désactivation admin, la conservation de la note, les refus visiteur et famille et l’absence de `DELETE`, y compris pour l’admin. Le contrôle a refusé les deux écarts simulés et les transactions de test ont été annulées. [Test calendrier](../tests/data04-calendar-options.sql)

### Conditions pour reprendre le plan

Le plan d’exécution du 14 décembre 2026 est établi sur `raphmagic`, commit `dcddd7410fc37bbd855361efbfb6efda8e39e389`. La sauvegarde chiffrée `data04-20261214T085313Z-0ef2d61b` et sa restauration isolée ont été validées. Les 54 empreintes de données de la copie restaurée concordaient avec BabyGo, ainsi que le journal et les ACL contrôlées. L’inventaire des 68 objets Storage était inchangé.

Les décisions retenues sont de préserver toutes les données et les notes actives et inactives, de conserver les ACL distantes de `service_role`, les quatre `PUBLIC EXECUTE` privés et COM06, puis d’appliquer le durcissement DATA04 des droits par défaut. Le socle historique reste une inscription de journal. Le contrôle `20261210103000` reste archivé et exclu du lot. Aucun reset, `db push` global, seed distant, rétablissement de `DELETE` ou effacement de données ne fait partie du plan.

Avant la première écriture, obtenir l’accord de Robin sur AGENCE02, confirmer que le relevé d’ACL correspond aux décisions retenues et convenir de la fenêtre d’intervention. Vérifier le point de sauvegarde au début de cette fenêtre, la référence BabyGo et le journal de départ, qui doit contenir seulement `20261208213000`. Relever les empreintes de schéma, des ACL et des données par table en lecture seule. Si le relevé a changé sans explication validée, suspendre avant la première étape.

### AGENCE02 — version à faire approuver par Robin

| Source de `supabase/migrations/20261209200000_agence02_notes_calendrier.sql` | Définition |
| --- | --- |
| `c547da24`, blob `c01d211d3dd644419a8f1d50bdd261227dbf2331` | Version d’origine observée sur BabyGo. Crée les notes sans `is_active` et accorde `DELETE` à `authenticated` sous une politique admin. C’est la référence proposée à Robin pour l’inscription de `20261209200000` **au journal uniquement**. |
| `dcddd7410fc37bbd855361efbfb6efda8e39e389`, blob `156eed0bbe3f84cf64d7258e303d2fa229b7318e` | Version fusionnée par la PR #17 sous le même horodatage. Crée `is_active` en cinquième position et omet `DELETE`. Elle reste dans le dépôt. La copier dans le dossier d’exécution pour l’inscription brouillerait la provenance de la définition initiale. |

Le correctif `20261209220000_agence02_notes_sans_delete.sql`, blob `10f2ea4153773cc788c9a23e789b9495808669c1`, explique l’état actuel de BabyGo. Il a ajouté `is_active` à la fin de la table et retiré la politique et le droit `DELETE`. Après accord avec Robin sur la provenance et vérification de cet état et de ses ACL, inscrire cette version séparément. La copie du SQL d’origine sert à consigner la définition historique. Elle ne doit jamais être exécutée sur BabyGo.

Les deux contrôles du calendrier doivent confirmer la même empreinte des notes avant et après chaque inscription, y compris les valeurs `is_active`, la RLS admin, les droits `UPDATE` déjà en place et l’absence de droit et de politique `DELETE` pour les rôles API publics.

## Historique de l’audit du 10 décembre 2026

Le relevé initial a été réalisé sur `raphmagic`, commit `18c8d95`, alors que `dev` pointait sur `b693bd2`. Les constats ci-dessous retracent les phases précédentes. Les décisions de clôture et les commandes restantes figurent en tête et en fin de ce rapport. [Ticket DATA04](https://trello.com/c/yZBERrAI)

## Méthode et périmètre

- CLI Supabase 3.5.0 avec `db query --read-only` pour lire l’historique et les catalogues PostgreSQL. Rejeu sur PostgreSQL 17.2 local, contre PostgreSQL 17.12 distant. Les définitions ont été comparées par empreinte, notamment via `pg_get_functiondef`, `pg_get_constraintdef`, `pg_get_indexdef` et `pg_get_triggerdef`. Les ACL ont été comparées par rôle et opération, les politiques par rôle, commande et expression.
- Comparaison de `public`, `private` et `babygo_security`, avec contrôle ciblé d’Auth, du catalogue, de Storage, des rôles et privilèges par défaut, des extensions et des déclencheurs DDL. Les définitions ET les droits ont servi à qualifier les écarts. Aucun contenu client, identifiant d’accès ou secret n’a été exporté vers Git.
- Les 40 fonctions, 6 déclencheurs et 34 politiques applicatives présents des deux côtés ont les mêmes définitions. Les 162 colonnes et 56 index communs concordent également. Les ACL ont été évaluées séparément des définitions et les écarts recensés ci-dessous.
- L’inventaire Edge montre `send-email` active, version 2, avec `verify_jwt=false`, conformément à `supabase/config.toml`. Les six fichiers TypeScript déployés sont identiques aux sources versionnées après normalisation des fins de ligne. Le contrôle des appels est effectué dans le handler. Le garde COM06 est désactivé sur le projet au moment du relevé. La fonction distante n’a pas été invoquée. Les valeurs d’environnement et les services gérés n’ont pas été audités comme des migrations applicatives.

## Comparaison des migrations

`supabase_migrations.schema_migrations` contient une seule version, `20261208213000`. La présence d’un objet seul ne justifie pas une inscription dans l’historique.

| Fichier versionné | Classement | Éléments vérifiés |
| --- | --- | --- |
| `supabase/migrations/seed.sql` | Divergente — schéma initial hors historique | Socle principalement conforme. Les droits et la politique d’ajout de stock, ainsi que certains droits d’exécution privés, diffèrent. Ce fichier non horodaté mêle DDL, ACL, RLS et données de démonstration. |
| `20261208213000` COM06 | Appliquée et enregistrée | Deux tables privées, deux index explicites, contraintes, RLS, trois RPC, propriétaires et droits concordants. Les paramètres initiaux observés sont cinq tentatives par minute, cinquante par jour et garde désactivé. |
| `20261209120000` STOCK04 | Non appliquée | `retire_product_unit(uuid,text,boolean)` et `restore_product_unit(uuid,text)` sont absentes. Le code stock appelle ces fonctions. |
| `20261209173000` AUTH02 | Appliquée mais non enregistrée | Définition du déclencheur de protection et de sa fonction, propriétaire et droits concordants. Le contrôle de fin de migration échoue s’il est rejoué après AGENCE02. |
| `20261209200000` AGENCE02 | Appliquée mais non enregistrée | Table, colonnes, index, contraintes, quatre politiques, fonction et déclencheur concordants. Les droits explicites des rôles API concordent. Les droits supplémentaires de `service_role`, absents d’un PostgreSQL nu, correspondent aux ACL par défaut du créateur observées sur BabyGo. |
| `20261209203000` CLIENT01, PR #16 | Appliquée mais non enregistrée | Définition, commentaire, propriétaire et droits de `PUBLIC`, `anon` et `authenticated` concordants. Un rejeu neuf avec les défauts de la CLI locale accorde aussi `EXECUTE` à `service_role`, droit absent de BabyGo. |
| `20261209210000` SUIVI01 | Appliquée mais non enregistrée | Corps, signature, propriétaire, `SECURITY DEFINER`, `search_path` et droits de `list_customers_for_admin` concordants. L’appel est refusé pour `anon` et réservé aux profils admin parmi les utilisateurs authentifiés. |
| `20261210090000` CAT05 | Non appliquée | Table, index, politiques, rôle de lecture et deux RPC absents. Présente sur `raphmagic` et dans la PR #15. |

IMA-01 est une opération de données à part, documentée hors de `supabase/migrations`. Le bucket public `catalogue-ima-01` contient 68 objets, dont 34 v2. Les 10 URL de catégorie et 24 URL produit correspondent aux chemins et objets v2 attendus, avec huit vues en situation principales. Les 34 WebP publics v2 ont la même empreinte SHA-256 que les fichiers versionnés. Le bucket est limité aux WebP et à 512 Kio par fichier. Les tables Storage contrôlées ont la RLS activée sans politique publique d’écriture, malgré des droits de table hérités sur certains objets gérés. Les rôles publics ne disposaient d’aucun droit `TRUNCATE` ou `TRIGGER` sur ces tables. La lecture des URL d’un bucket public relève du service Storage.

## Anomalies et arbitrages

| Gravité | Constat | Suite à arbitrer |
| --- | --- | --- |
| Haute | Historique incomplet. AUTH02, AGENCE02 et SUIVI01 sont présents sans inscription. Un rejeu global rencontre des objets existants et le contrôle AUTH02. | Valider l’équivalence et l’ordre sur une copie avant toute réconciliation. Aucun marquage global. |
| Haute | Reconstruction automatisée incomplète. Le premier fichier horodaté, COM06, échoue sans le schéma `private`, créé seulement par `supabase/migrations/seed.sql`. Ce dernier vérifie qu’il s’exécute sur une base vierge et insère 10 catégories, 8 produits et 21 exemplaires. | Versionner une baseline de schéma datée avant COM06 pour les bases neuves et déplacer les catalogues de démonstration vers un seed local distinct après les migrations. Conserver le fichier historique comme référence auditée. [Comportement des seeds Supabase](https://supabase.com/docs/guides/local-development/seeding-your-database) |
| Haute | AUTH02 refuse tout `DELETE` accordé aux rôles de l’API sur une table publique, sans prendre la RLS en compte. AGENCE02 accorde `DELETE` à `authenticated` sur `public.calendar_notes`, avec `Admin delete calendar notes` et `babygo_security.is_admin()` pour filtrer les demandes. Le rejeu d’AUTH02 après AGENCE02 échoue avec `Droit DELETE inattendu sur public.calendar_notes`. Dans l’ordre historique, AUTH02 précède AGENCE02. | Faire choisir aux responsables entre une exception auditée avec RLS admin et une suppression admin via RPC dédiée, avec révocation du droit direct. Couvrir le cas famille/admin et l’invariant global dans un contrôle de fin de chaîne. Toute correction doit être additive et revue par les deux responsables. |
| Haute | L’ajout d’un exemplaire utilise `product_units.insert({ product_id, inventory_code })`. Le distant possède les deux droits `INSERT` ciblés et une politique réservée aux administrateurs. Les trois éléments manquent dans le SQL versionné. | Faire valider par Robin une migration additive qui documente la divergence et reproduit les droits minimums sur une base neuve. Sur BabyGo, toute correction doit vérifier l’équivalence des éléments déjà installés avant d’agir. |
| Haute, préventive | Les privilèges par défaut observés pour `postgres` dans `public` comprennent `TRUNCATE`, `REFERENCES`, `TRIGGER` et `MAINTAIN` pour `anon` et `authenticated`. Aucun droit effectif `TRUNCATE` n’a été trouvé pour ces rôles sur les tables applicatives auditées. Une prochaine table pourrait toutefois l’hériter. La RLS ne protège pas `TRUNCATE`. | Tester les privilèges effectifs et par colonne, propriétaires, rôles hérités et droits `EXECUTE` à chaque migration. Faire approuver un durcissement des ACL par défaut limité au schéma applicatif, avec des droits explicites par fonctionnalité. [RLS PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) |
| Moyenne | STOCK04 manque à distance alors que l’interface appelle ses RPC. CAT05 dépend de la validation de la PR et de l’application de sa migration. | Traiter STOCK04 séparément, puis planifier CAT05. Valider les refus d’accès et le parcours admin après installation. |
| Faible | Quatre fonctions privées d’horodatage ont un droit `EXECUTE` supplémentaire accordé à `PUBLIC` sur le distant. `anon` et `authenticated` n’ont pas `USAGE` sur `private`. `ensure_rls` appelle aussi `public.rls_auto_enable()` sur les créations de tables du projet géré, sans équivalent dans le socle PostgreSQL nu. | Répertorier les ACL privées à aligner après revue. Distinguer les automatismes de plateforme des migrations Baby GO et garder des `ENABLE ROW LEVEL SECURITY` explicites dans le SQL applicatif. |

Pour `payments_provider_check`, la comparaison des définitions décompilées montre une différence de parenthésage des mêmes trois conditions réunies par `AND`. Les deux définitions imposent un fournisseur de 1 à 100 caractères, en minuscules et sans espaces de bord. Cet écart ne nécessite pas de correction métier.

## Essais isolés

- Reconstruction suivant `seed.sql` → COM06 → STOCK04 → AUTH02 → AGENCE02 → SUIVI01 → CAT05. L’échec attendu de COM06 a aussi été reproduit sur une base locale sans le socle. Le rejeu avec le socle et les données de démonstration s’est terminé sans réécriture des données préexistantes de sept tables contrôlées par empreinte. Des profils, une réservation et sa ligne avaient été créés localement avant la chaîne pour vérifier la conservation.
- Les 31 contrôles AUTH02, les tests SQL CAT05, le cycle admin des notes de calendrier et la lecture admin des clients et de leurs réservations passent. Les contrôles négatifs couvrent le changement de rôle, l’accès aux profils et aux réservations d’autrui, les notes et les clients par un non-admin, ainsi que l’écriture et la lecture directe des avis par un visiteur.
- Disponibilité et STOCK04 validées. Le retrait exige une confirmation quand une réservation future existe, réduit le stock louable sans annuler cette réservation, puis la remise en état passe par `cleaning`. Les deux scripts IMA-01 ont été rejoués avec des métadonnées Storage locales, puis les 34 associations ont été lues sous `anon`.
- Sur une copie locale, l’ajout d’un exemplaire par un admin est refusé avec les seuls droits versionnés. Avec les deux droits d’insertion et la politique relevés sur BabyGo, le même ajout est autorisé à l’admin et refusé à la famille. La transaction de test a été annulée.
- Un second rejeu a simulé les droits par défaut de BabyGo. Le contrôle a constaté le droit `TRUNCATE` hérité par les rôles publics sur une table de test avec RLS activée, sans exécuter de `TRUNCATE`. Le rejeu complet passe aussi dans ce contexte.
- Chrome a vérifié les connexions famille et admin avec redirection vers `/compte` et `/stock`, la confirmation du mot de passe, les trois actions calendrier, l’historique client et le rendu CAT05 à 320, 390 et 1 440 px. Les services Auth et Storage sont simulés dans PostgreSQL et les réponses HTTP de l’application sont simulées dans Chrome. Ces essais ne couvrent pas les services gérés en conditions réelles.
- COM06 validé en SQL pour le garde désactivé, la réservation d’événement, l’enregistrement de résultat, le doublon et le quota. Les 20 tests Deno ont réussi avec le réseau interdit. `npm run build`, `npm run lint` et `git diff --check` passent.

## Plan de sauvegarde et de restauration

1. Après accord, identifier un point de restauration avant intervention et vérifier les capacités déjà disponibles sur le projet. Si aucun point approprié n’existe, préparer un export logique autorisé avec schéma, données, versions et ACL applicatives, dans un emplacement chiffré à accès restreint. Faire valider le temps de remise en service et la perte maximale acceptable avec l’équipe.
2. Sauvegarder séparément les objets Storage et leurs empreintes, ainsi que les sources Edge, leur configuration sans valeurs secrètes et les paramètres de projet pertinents. La sauvegarde PostgreSQL couvre les métadonnées Storage. [Sauvegardes Supabase et objets Storage](https://supabase.com/docs/guides/platform/backups)
3. Vérifier la restauration sur une cible isolée approuvée. Contrôler les volumes, référentiels, rôles, accès publics et admin, liens d’images et historiques. Maintenir les intégrations externes et le mailer désactivés pendant cet essai.
4. En cas d’écart après une future intervention, arrêter les écritures prévues, relever les changements intervenus depuis le point de sauvegarde et privilégier une correction additive validée. Une restauration du projet commun nécessite une décision explicite et un plan de récupération des écritures postérieures au point choisi.

## Réconciliation et ordre de déploiement proposés

1. Réunir les responsables DATA02, AUTH02, AGENCE02, STOCK04 et SUIVI01. Valider la baseline, l’insertion d’exemplaires et la règle de suppression des notes. Documenter les droits hérités considérés comme attendus et les écarts qui exigent un correctif.
2. Construire une baseline **sans données de démonstration**, horodatée avant COM06. Placer les données fictives dans `supabase/seed.sql` ou un fichier déclaré dans `[db.seed]` et réservé aux environnements locaux. Garder les références nécessaires à l’application dans une étape dédiée, si l’équipe les valide comme données métier. Rejouer l’installation sur une base vierge et la mise à niveau sur une copie représentative. [Ordre des seeds Supabase](https://supabase.com/docs/guides/local-development/seeding-your-database)
3. Avant de toucher à l’historique, comparer à nouveau les définitions, les ACL et les propriétaires sur la cible sauvegardée. Préparer un dossier de preuve par version déjà équivalente. Inscrire uniquement celles dont l’équivalence est prouvée, après autorisation séparée. Conserver COM06 comme entrée existante. Les objets préexistants d’AUTH02, AGENCE02 et SUIVI01 doivent être traités sans rejouer leurs DDL sur place.
4. Traiter STOCK04 comme une migration à exécuter, en conservant sa position après COM06 et avant les versions ultérieures dans le plan de mise à niveau. Examiner séparément toute différence de baseline et appliquer seulement les correctifs additifs approuvés. CAT05 vient après SUIVI01 et après validation de la PR #15. La présence d’un fichier local ne constitue pas un motif pour le noter comme appliqué.
5. Présenter l’ordre exact et la liste des opérations pour approbation avant exécution sur BabyGo. Contrôler le projet cible, le plan de retour arrière et l’historique avant et après chaque lot. **L’intervention DATA04 n’a exécuté aucune de ces opérations distantes.**

## Procédure commune pour l’équipe

- Créer des migrations SQL horodatées et uniques, relues avant livraison. Séparer DDL, données de référence, fixtures locales et opérations Storage. Après publication, corriger par une migration suivante. Tout ajout de rôle, droit, fonction `SECURITY DEFINER` ou politique RLS doit être couvert par des tests de lecture autorisée et refusée, et par des contrôles d’écriture, de `TRUNCATE`, de droits par défaut et de `search_path`.
- Sur une base locale jetable, appliquer dans l’ordre le socle, les migrations et le seed de test. Vérifier aussi une mise à niveau depuis la dernière version réellement déployée. Le contrôle préalable à un déploiement compare l’inventaire et l’historique en lecture seule. La revue d’équipe décide du traitement de chaque écart avant d’autoriser une commande qui écrit.
- Joindre à chaque revue de migration la preuve du rejeu local, les changements de données attendus, les tests d’accès et la procédure de récupération. Garder les secrets et exports hors du dépôt.

## Validation après un déploiement autorisé

1. Relire le journal distant et les définitions attendues. Vérifier les propriétaires, droits `EXECUTE`, ACL de colonnes, RLS, index et liens de référence. Confirmer l’absence de droits directs superflus sur les tables applicatives.
2. Tester les parcours visiteur, famille et admin en respectant les permissions du projet. Vérifier le catalogue et ses liens WebP publics, la disponibilité, les actions stock, les notes du calendrier et l’historique client. Tester les avis publiés et les refus d’écriture via les rôles publics.
3. Comparer les volumes de données et les références Storage avec le point de contrôle. Vérifier les droits et la version de `send-email` sans envoi réel. Laisser le garde mailer dans l’état opérationnel approuvé.

## Corrections locales proposées

Les candidats ci-dessous sont préparés sur `raphmagic`, avec CAT05 encore en revue dans la PR #15. La procédure locale proposée à Bryan pour TECH02 se trouve dans [DATA04-installation-locale.md](DATA04-installation-locale.md).

| Candidat | Périmètre |
| --- | --- |
| `20261208090000_data04_initial_schema.sql` | Socle sans données, ordonné par préconditions et extensions, tables et relations, fonctions et déclencheurs, permissions et RLS, puis contrôles. La garde interrompt son exécution sur un schéma Baby GO déjà initialisé. Les schémas gérés par Supabase sont initialisés par la CLI. |
| `supabase/seed.sql` et `[db.seed]` | Jeu de démonstration de 10 catégories, 8 produits et 21 exemplaires, exécuté après les migrations par la CLI. Le fichier `supabase/migrations/seed.sql` est conservé comme référence historique. Les associations et fichiers Storage IMA-01 relèvent d’une opération de données séparée. |
| `20261210101000_data04_public_table_defaults.sql` | Retire les droits implicites sur les futures tables et vues de `public` créées par `postgres` pour `PUBLIC`, `anon` et `authenticated`, y compris `TRUNCATE`, `REFERENCES`, `TRIGGER` et `MAINTAIN`. Les accès API nécessaires sont déclarés explicitement dans les nouvelles migrations. Les droits existants sur les objets, `service_role`, Auth, Storage, les fonctions et les paramètres des rôles gérés restent hors de ce périmètre. |
| `20261210102000_data04_stock_admin_insert.sql` | Accorde à `authenticated` les droits `INSERT` sur `product_units.product_id` et `product_units.inventory_code`. La politique `Admin insert product units` applique `WITH CHECK ((SELECT babygo_security.is_admin()))`. La migration vérifie la RLS, l’absence d’autres chemins d’insertion API et, si elle existe, la définition de la politique. Elle interrompt son exécution si un droit plus large ou une politique divergente est détecté. |
| `20261210103000_data04_public_security_checks.sql` | Vérifie en fin de chaîne la RLS, les droits `DELETE` et `TRUNCATE`, les lectures anonymes directes et la protection du rôle AUTH02. L’unique exception de suppression concerne `calendar_notes` pour `authenticated`, avec la politique et le prédicat admin audités. Le fichier ne crée aucun objet et peut être exécuté seul. |

Les tables applicatives auditées appartiennent à `postgres`. Les droits par défaut suivent le rôle qui crée l’objet, même si son propriétaire change ensuite. La procédure locale impose de vérifier ce rôle pour les nouvelles tables de `public`. La migration détecte les droits de table globaux de `postgres` pour les rôles publics et échoue s’ils existent, car une révocation limitée au schéma ne peut pas les retirer. Les défauts de `supabase_admin` observés sur la plateforme restent un point de contrôle pour toute table créée par un rôle géré. [Privilèges par défaut dans PostgreSQL 17](https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html)

### Options pour AUTH02 et AGENCE02

| Option | Protection et compatibilité | Impact pour Robin |
| --- | --- | --- |
| Exception limitée dans `calendar_notes_exception.sql` | Garde additive en fin de chaîne. `authenticated` conserve `DELETE` sur `calendar_notes` et seule la politique de suppression réservée aux administrateurs autorise une ligne. Le contrôle rejette les autres droits `DELETE` publics, l’absence ou le contournement de la RLS et l’ajout d’une politique de suppression concurrente. La migration AUTH02 historique reste appliquée avant AGENCE02 et ne doit pas être rejouée ensuite. | L’appel `supprimerNote()` continue à utiliser la suppression directe. La sécurité dépend du maintien de la politique RLS contrôlée. |
| RPC dans `calendar_notes_delete_rpc.sql` | Retire le `DELETE` direct d’`authenticated`. La fonction `SECURITY DEFINER`, détenue par `postgres`, utilise un `search_path` vide et des noms qualifiés. Le corps vérifie le JWT et le rôle admin en base avant de supprimer la note identifiée par son UUID. Seul `authenticated` reçoit `EXECUTE` parmi les rôles API publics. Cette voie ajoute une fonction privilégiée à maintenir et rend le contrôle global de `DELETE` compatible avec le calendrier. | Adapter `supprimerNote()` à `agence_delete_calendar_note` et gérer le résultat booléen. Coordonner la bascule avec Robin, car l’ancienne interface perdrait le droit de supprimer une note dès la révocation. |

L’option A a été retenue. Le contrôle final intègre son invariant, vérifie l’unicité de la politique de suppression et contrôle aussi le propriétaire, le `search_path`, les droits d’exécution et l’empreinte du prédicat admin. AUTH02 et AGENCE02 historiques restent inchangées. Les prototypes de comparaison sont conservés dans `supabase/data04/options/`.

### Résultats de la préparation locale

- `supabase start` avec la CLI 3.5.0, Docker et PostgreSQL 17.12 a initialisé une base vierge. La CLI a appliqué les neuf versions dans l’ordre et chargé le seed déclaré, sans préparation SQL manuelle. Les trois comptages attendus sont 10, 8 et 21. Le rejeu du socle sur une base peuplée est refusé. Un rejeu indépendant sur PostgreSQL 17.2 a retrouvé les 475 entrées de l’inventaire du socle historique, avec les mêmes définitions et permissions.
- Sur une deuxième base isolée, `supabase migration up` a ajouté les deux versions correctives. Les empreintes des catégories, produits, exemplaires, images, profils, réservations, lignes de réservation, notes et avis étaient identiques avant et après. Les ACL de table de `public`, Auth et Storage étaient également identiques. La politique stock et les deux droits déjà présents représentaient l’état relevé lors de l’audit. Une table de contrôle créée par `postgres` héritait de `TRUNCATE` avant la correction. Après la correction, elle n’accordait aucun droit de table à `anon` ou `authenticated`.
- Sur une troisième base isolée, AUTH02, AGENCE02 et SUIVI01 étaient déjà enregistrées et STOCK04 manquait. Avec STOCK04 comme seul fichier en attente, `supabase migration up --include-all` a ajouté ses deux RPC et sa seule version, sans rejouer les migrations suivantes. Cet essai couvre une lacune d’historique, pas l’inscription des versions déjà équivalentes sur BabyGo.
- Les 31 tests SQL AUTH02, les tests CAT05 et les tests DATA04 passent sur la pile Supabase locale. Les deux options de calendrier ont été testées dans des transactions annulées. L’option A permet la suppression directe à l’admin, tandis que la famille n’affecte aucune ligne et que le visiteur reçoit un refus. L’option B refuse les appels visiteur et famille ainsi que la suppression directe de l’admin. Le propriétaire, le `search_path`, les droits et le résultat de la RPC ont été contrôlés.
- Avec les API locales Auth, PostgREST et Storage, l’inscription famille a conservé le rôle `customer` malgré une demande de rôle admin. Les connexions famille et admin, l’isolement des profils, la lecture du catalogue, les refus d’insertion de stock, l’ajout et le retrait admin, le calendrier, la lecture publique des statistiques CAT05 et la lecture publique d’un WebP sans droit d’écriture ont été vérifiés. Les 34 associations IMA-01 et la lecture du suivi clients ont aussi passé les tests SQL sur la reproduction PostgreSQL isolée. Les tests de migration n’ont utilisé que des jeux de démonstration et des fixtures fictives.
- Les tests SQL du garde COM06 et les 20 tests Deno avec le réseau interdit passent. Aucun e-mail réel n’a été envoyé. `npm run build`, `npm run lint` et `git diff --check` passent.

### Réconciliation par version

Sur BabyGo, le socle historique a déjà créé des objets et le catalogue contient des données de travail. Toute mise à niveau commence par une copie restaurée et un inventaire récent en lecture seule. La sauvegarde et l’essai de restauration décrits plus haut sont des prérequis, avec export séparé de l’historique, des ACL et des objets Storage.

| Version | Preuve requise ou divergence connue | Action à proposer après validation |
| --- | --- | --- |
| `20261208090000` et ancien `seed.sql` | Comparer extensions et schémas, propriétaires, relations, contraintes, index, définitions de toutes les fonctions et déclencheurs, RLS et ACL. Écarts connus sur les deux droits d’insertion, la politique stock, quatre droits `PUBLIC EXECUTE` privés, les défauts de plateforme et le parenthésage équivalent de `payments_provider_check`. Examiner séparément chaque écart, y compris les quatre droits privés. Le contenu métier et le seed fictif ne servent pas à prouver la baseline. | Baseline candidate à une inscription d’historique après équivalence du schéma et approbation explicite des écarts. La garde interdit son exécution sur la base existante. |
| `20261208213000` COM06 | Comparer les deux tables privées, contraintes, index, politiques, trois RPC, propriétaires et droits. Contrôler la configuration du garde séparément de l’historique. | Conserver la version enregistrée. |
| `20261209120000` STOCK04 | Confirmer l’absence de `retire_product_unit` et `restore_product_unit`, contrôler préconditions, droits et dépendances des deux définitions complètes sur la copie. | Appliquer la migration originale dans l’ordre prévu. |
| `20261209173000` AUTH02 | Comparer les définitions de la fonction et du déclencheur, propriétaire et ACL, puis contrôler le résultat sur les permissions. Le rejeu après AGENCE02 échoue sur le droit `DELETE` de `calendar_notes` indépendamment du comportement correct du déclencheur. | Candidate à une inscription d’historique sans rejeu après validation de l’option calendrier et de ses invariants. |
| `20261209200000` AGENCE02 | Comparer table, colonnes, contraintes, index, fonction, déclencheur, quatre politiques et droits directs ou hérités. Vérifier les droits de `service_role` séparément. | Candidate à une inscription sans rejeu si les définitions concordent. Toute solution calendrier est une étape additive distincte. |
| `20261209203000` CLIENT01 | PR #16 vérifiée au commit `f118f35371e0579969410b1ea55ce5a914a20b00`, blob SQL `47bdfe5dbe32d243a228b861ee5173a7b1fd59db`. Corps, signature, commentaire, `STABLE SECURITY DEFINER`, propriétaire `postgres` et `search_path` vide correspondent exactement. Les ACL de BabyGo accordent `EXECUTE` à `authenticated` et au propriétaire. La CLI locale accorde également `EXECUTE` à `service_role` par défaut. Sous les défauts distants reproduits en transaction locale, cette différence disparaît. | Après validation de la PR #16 et de la conservation de l’ACL distante, inscrire la version sans rejouer le SQL. Si l’équipe demande la même ACL sur toutes les bases neuves, soumettre une correction additive ciblée pour `service_role` dans une version distincte. |
| `20261209210000` SUIVI01 | Comparer signature, corps, propriétaire, `SECURITY DEFINER`, `search_path`, droits et refus pour les profils non-admin. | Candidate à une inscription sans rejeu si l’équivalence est confirmée. |
| `20261210090000` CAT05 | Confirmer l’absence de la table, des contraintes et index associés, des politiques, du rôle de lecture et des deux RPC. Revalider la version finale après la revue de la PR #15. | Appliquer après SUIVI01 si la version est approuvée. |
| `20261210101000` et `20261210102000` | Comparer les ACL par défaut et les propriétaires. Vérifier les deux ACL de colonne et la politique d’ajout relevées lors de l’audit. | Appliquer les deux corrections candidates en dernier, après approbation. La migration stock contrôle la politique distante existante avant de compléter les droits. |
| `20261210103000` | Contrôle historique avec exception calendrier. | Remplacé par `20261210150000` et archivé. |

Ordre proposé sur une copie restaurée, à reproduire uniquement après autorisation sur BabyGo.

1. Vérifier le point de restauration, les préconditions de chaque opération et l’empreinte des fichiers SQL. Réconcilier `20261208090000` si l’équivalence est validée et conserver `20261208213000` tel qu’enregistré.
2. Isoler `20261209120000` comme seul fichier en attente dans une copie de travail qui contient également toutes les versions déjà enregistrées. Appliquer STOCK04 puis contrôler ses deux RPC, leurs droits et l’historique. Si des versions ultérieures sont déjà enregistrées le jour de l’intervention, utiliser l’option `--include-all` uniquement après avoir confirmé que STOCK04 est le seul fichier en attente. L’insertion chronologique a été testée localement.
3. Rapprocher successivement `20261209173000`, `20261209200000`, `20261209203000` et `20261209210000` si chaque preuve d’équivalence est acceptée. Vérifier l’historique après chaque inscription. Arrêter la séquence si un objet, une ACL ou une politique diverge de l’état approuvé.
4. Appliquer `20261210090000` après validation de la PR #15. Appliquer ensuite `20261210101000` puis `20261210102000` si l’équipe les valide. Comparer les droits effectifs et les empreintes des données avant et après ce lot.
5. Le plan du 10 décembre prévoyait `20261210103000` comme contrôle final. La clôture remplace cette étape par `20261210150000`, selon la séquence de déploiement ci-dessous. Aucun changement de schéma, de données ou d’historique distant n’a été réalisé.

## Audit distant actualisé et sauvegarde

Le nouveau contrôle en lecture seule retrouve `20261208213000` COM06 comme seule entrée de l’historique. Les définitions et ACL déjà examinées sont identiques au relevé précédent. Un contrôle distinct des catalogues a retrouvé zéro table publique sans RLS, zéro permission API inattendue `DELETE` ou `TRUNCATE`, zéro lecture anonyme directe hors catalogue et une seule politique de suppression conforme sur `calendar_notes`. Les droits de modification du rôle des profils restent bloqués.

La définition de `public.get_my_reservations()` provient de CLIENT01 dans la PR #16. Elle est rattachée à `20261209203000_client01_mes_reservations.sql`, entre AGENCE02 et SUIVI01. Le fichier a été repris à l’identique dans une copie temporaire des migrations. Supabase CLI 3.5.0 a appliqué les onze versions avec DATA04, puis les données de démonstration. Les tests avec deux familles fictives confirment l’isolement des réservations, le refus visiteur, le résultat vide sans identité et la projection de quatre champs catalogue avec l’image principale. Les tests AUTH02, CAT05 et DATA04 passent sur cette chaîne. Le fichier de Yuliia, la PR et la branche de travail sont restés intacts. [PR #16 et migration CLIENT01](https://github.com/Tawfik00/Projet-BaybyGo/pull/16/files)

Le socle local correspond au DDL du `seed.sql` historique. L’inventaire en PostgreSQL isolé retrouve les mêmes 475 entrées de définition et de droits. Il ne contient ni le DDL des migrations COM06, STOCK04, AUTH02, AGENCE02, SUIVI01 et CAT05, ni leurs objets, ni les lignes du seed. Une pile Supabase CLI 3.5.0 neuve a appliqué les dix versions, dont le contrôle global final, puis chargé les jeux de démonstration. Le contrôle final a également été appliqué seul sur une autre base peuplée, avec une empreinte des notes identique. Les essais SQL et PostgREST vérifient le cycle admin et les refus pour les familles et les visiteurs. Les tests SQL contrôlent aussi le rejet d’un droit `DELETE` hors calendrier et d’une politique de suppression concurrente.

### Sauvegarde requise avant une intervention distante

- `supabase backups list` ne retourne aucune sauvegarde listée et PITR est désactivé. La sauvegarde logique de BabyGo a été effectuée le 10 décembre 2026 via le Session pooler, avec TLS `verify-full` et mot de passe saisi dans Git Bash. L’archive de la base et l’export des rôles sans mots de passe sont chiffrés avec DPAPI dans le profil Windows, hors Git. Les empreintes SHA-256 du manifeste ont été vérifiées avant restauration. [Sauvegardes Supabase](https://supabase.com/docs/guides/platform/backups)
- L’archive BabyGo a été restaurée sur PostgreSQL 17.12 dans un conteneur local sans réseau ni port publié, avec stockage temporaire en mémoire. Les huit comptages et l’historique concordent avec la source. Les 560 entrées de l’inventaire technique correspondent après normalisation du `search_path` et prise en compte du parenthésage équivalent de deux contraintes `CHECK`. Le contrôle DATA04 passe sur la base restaurée. Le déclencheur géré `ensure_rls` est actif avec ses propriétaires d’origine, et `postgres` a retrouvé l’attribut `NOSUPERUSER` de la source après la restauration.
- La table des matières PostgreSQL contient les données des 54 tables contrôlées dans `public`, `private`, `auth`, `storage` et `supabase_migrations`. Les 27 tables Auth sont présentes, dont les utilisateurs et leurs identités, les sessions, les jetons de renouvellement, les facteurs et les données de défi MFA. Les réglages de service Auth hors base, les clés de signature et les secrets Edge dépendent d’une procédure de restauration distincte, sous contrôle des responsables autorisés.
- L’audit en lecture seule après la sauvegarde Storage relève le même historique, les mêmes 560 entrées de schéma et de droits, et les mêmes métadonnées sur tous les objets Storage. Les empreintes de données de 50 tables sur 54 concordent. Les quatre différences sont dans `auth.sessions`, `auth.refresh_tokens`, `auth.mfa_amr_claims` et `auth.users`. Pour les utilisateurs, l’empreinte concorde une fois seuls `last_sign_in_at` et `updated_at` exclus. Actualiser le point de sauvegarde PostgreSQL au début de la fenêtre d’intervention pour capturer l’activité Auth récente.
- La sauvegarde Storage distincte contient les 68 objets présents dans `catalogue-ima-01`, soit 9 451 336 octets avant chiffrement. Chaque téléchargement HTTPS a été comparé à la taille et à l’ETag MD5 de la source. Après réouverture des fichiers DPAPI, les 68 empreintes SHA-256 ont été vérifiées. Le manifeste chiffré conserve le bucket, le chemin, la version, le type et les empreintes des objets. L’inventaire a été relu après le téléchargement et n’a pas changé. Les archives sont hors Git dans le profil Windows et nécessitent le compte DPAPI ayant effectué le chiffrement. [Sauvegarde des objets Storage](https://supabase.com/docs/guides/storage/management/download-objects)
- La répétition locale a produit une archive logique au format custom et un export des rôles sans mots de passe, chiffrés avec DPAPI dans un emplacement hors Git. L’archive logique a été restaurée dans une base vierge d’une seconde instance Supabase locale. La restauration a conservé les propriétaires grâce au rôle local `supabase_admin`. Les empreintes Auth, produits, stock, réservations, notes, buckets et historique ont concordé. Les contrôles RLS, stock et calendrier ont été rejoués après restauration. Seules des données fictives ont été utilisées.
- Pour la véritable sauvegarde, utiliser un accès PostgreSQL déjà autorisé, en TLS avec certificat vérifié, via une connexion directe ou le pooler de session. Vérifier la lisibilité des schémas gérés, de l’historique et des tables applicatives avant tout export. Préparer un dossier chiffré à accès restreint hors dépôt et un moyen de restitution de la clé pour les responsables de la restauration. Capturer l’archive logique complète et le relevé des rôles sans mots de passe. Conserver les objets Storage et leurs empreintes séparément, ainsi que les sources Edge et l’inventaire de configuration sans valeurs secrètes. [Export et restauration Supabase](https://supabase.com/docs/guides/self-hosting/restore-from-platform)
- Avant toute réconciliation, restaurer l’archive déchiffrée dans une instance PostgreSQL 17 isolée de versions et extensions compatibles, avec les rôles nécessaires et les services sortants désactivés. Vérifier les propriétaires, ACL, RLS, clés étrangères, historique, empreintes et séquences. Comparer les inventaires Storage et contrôler que le mailer ne peut rien envoyer. Une restauration complète sur BabyGo nécessiterait une autorisation séparée.

Les commandes de sauvegarde sont à lancer dans un terminal séparé, avec `babygo_backup` comme service PostgreSQL existant, un identifiant fourni par le mécanisme de mots de passe local et `$data04EncryptedDir` pointant sur un volume chiffré vérifié. Arrêter si un export échoue ou signale un objet inaccessible. Les commandes de restauration utilisent un service PostgreSQL local distinct, une base vierge et le rôle local autorisé à attribuer les propriétaires d’origine.

```powershell
$env:PGSSLMODE = 'verify-full'
$env:PGOPTIONS = '-c default_transaction_read_only=on'
pg_dump --no-password --format=custom --dbname 'service=babygo_backup' --file (Join-Path $data04EncryptedDir 'babygo.pgcustom')
pg_dumpall --no-password --globals-only --no-role-passwords --dbname 'service=babygo_backup' --file (Join-Path $data04EncryptedDir 'babygo-roles.sql')
```

Dans le terminal de restauration isolé, examiner d’abord l’inventaire `pg_restore --list` et les rôles requis. Les rôles Supabase intégrés sont fournis par l’instance compatible. Préparer séparément les rôles applicatifs nécessaires avec les attributs et appartenances constatés.

```powershell
pg_restore --no-password --exit-on-error --single-transaction --no-subscriptions --dbname 'service=babygo_restore_isole' (Join-Path $data04EncryptedDir 'babygo.pgcustom')
```

### Séquence définitive et commandes de déploiement

**Commandes soumises à autorisation.** Les décisions du plan sont actées. Il reste à confirmer AGENCE02 avec Robin, à valider le relevé des ACL d’ouverture et à convenir de la fenêtre d’intervention avant toute écriture distante.

Préparer un dossier hors Git contenant les 13 fichiers SQL approuvés, avec le blob historique AGENCE02 validé par Robin. Les fichiers fusionnés restent intacts dans `raphmagic`. Charger les fonctions ci-dessous. Elles ne déclenchent aucune écriture tant qu’une étape n’est pas invoquée.

```powershell
$babyGoRef = 'yzaxxenwcytklojbhhvn'
$reviewed = (Resolve-Path -LiteralPath (Read-Host 'Dossier des migrations SQL approuvees')).ProviderPath
$script:data04ExpectedLedger = @('20261208213000')
$script:data04Plan = [ordered]@{
    '20261208090000' = $true
    '20261208213000' = $true
    '20261209120000' = $false
    '20261209173000' = $true
    '20261209200000' = $true
    '20261209203000' = $true
    '20261209210000' = $true
    '20261209220000' = $true
    '20261210090000' = $false
    '20261210101000' = $false
    '20261210102000' = $false
    '20261210143000' = $true
    '20261210150000' = $false
}

$agence = Join-Path $reviewed '20261209200000_agence02_notes_calendrier.sql'
$agenceBlob = & git hash-object --no-filters -- $agence
if ($LASTEXITCODE -ne 0 -or $agenceBlob -cne 'c01d211d3dd644419a8f1d50bdd261227dbf2331') {
    throw 'La copie AGENCE02 ne correspond pas au blob historique de ce plan.'
}

function Confirm-Data04Ledger {
    $result = & npx.cmd supabase db query "--remote=$babyGoRef" --read-only --output-format json 'SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version'
    if ($LASTEXITCODE -ne 0) { throw 'Lecture du journal Supabase en echec.' }
    $versions = @(($result -join "`n" | ConvertFrom-Json).rows | ForEach-Object { $_.version })
    if (($versions -join ',') -cne (($script:data04ExpectedLedger | Sort-Object) -join ',')) {
        throw 'Historique inattendu. Suspendre et refaire la comparaison.'
    }
}

function Invoke-Data04Step([string]$version) {
    Confirm-Data04Ledger
    $next = $script:data04Plan.Keys | Where-Object { $_ -notin $script:data04ExpectedLedger } | Select-Object -First 1
    if (!$next -or $version -cne $next) { throw 'Version hors ordre ou deja inscrite.' }
    $stage = Join-Path $env:TEMP ('babygo-deploy-' + [Guid]::NewGuid().ToString('N'))
    $migrations = Join-Path $stage 'supabase/migrations'
    New-Item -ItemType Directory -Path $migrations -Force -ErrorAction Stop | Out-Null
    Set-Content -LiteralPath (Join-Path $stage 'supabase/config.toml') -Encoding Ascii -ErrorAction Stop -Value 'project_id = "babygo-data04-deploy"'
    foreach ($entry in ($script:data04ExpectedLedger + $version)) {
        $files = @(Get-ChildItem -LiteralPath $reviewed -File -Filter "${entry}_*.sql")
        if ($files.Count -ne 1) { throw "Fichier approuve manquant ou ambigu pour $entry." }
        Copy-Item -LiteralPath $files[0].FullName -Destination $migrations -ErrorAction Stop
    }
    if ($script:data04Plan[$version]) {
        & npx.cmd supabase migration repair $version --status applied --workdir $stage "--remote=$babyGoRef"
    } else {
        & npx.cmd supabase migration up --workdir $stage "--remote=$babyGoRef"
    }
    if ($LASTEXITCODE -ne 0) { throw "Operation $version en echec. Suspendre." }
    $script:data04ExpectedLedger += $version
    Confirm-Data04Ledger
}

```

Exécuter une seule ligne du tableau à la fois après autorisation. Chaque invocation vérifie le journal avant et après, et prépare un répertoire temporaire contenant uniquement les versions enregistrées et le fichier de l’étape. `Inscrire` exécute `migration repair --status applied` et touche uniquement le journal. `Appliquer` exécute `migration up` avec la seule migration en attente.

| Version | Action et appel | Contrôle spécifique avant de poursuivre |
| --- | --- | --- |
| `20261208090000` · Socle | Inscrire avec `Invoke-Data04Step '20261208090000'` | Aucun DDL du socle exécuté. Schéma et ACL identiques, y compris les quatre `PUBLIC EXECUTE` privés. |
| `20261208213000` · COM06 | Conserver, aucune commande | Version déjà enregistrée. Objets, permissions et configuration du garde mailer inchangés. |
| `20261209120000` · STOCK04 | Appliquer avec `Invoke-Data04Step '20261209120000'` | Les RPC de retrait et de rétablissement sont présentes, avec leurs propriétaires et droits attendus. Aucune ligne de stock modifiée. |
| `20261209173000` · AUTH02 | Inscrire avec `Invoke-Data04Step '20261209173000'` | Déclencheur de protection et droits sur `profiles.role` inchangés. |
| `20261209200000` · AGENCE02 historique | Inscrire avec `Invoke-Data04Step '20261209200000'` | SQL historique approuvé consigné au journal. Notes, RLS et ACL inchangées. Aucun droit `DELETE` rétabli. |
| `20261209203000` · CLIENT01 | Inscrire avec `Invoke-Data04Step '20261209203000'` | `get_my_reservations()` garde sa définition et ses droits distants, sans `EXECUTE` pour `service_role`. |
| `20261209210000` · SUIVI01 | Inscrire avec `Invoke-Data04Step '20261209210000'` | `list_customers_for_admin()` garde sa vérification admin et ses ACL distantes. |
| `20261209220000` · AGENCE02 sans DELETE | Inscrire avec `Invoke-Data04Step '20261209220000'` | `is_active`, droits `UPDATE`, RLS et données des notes inchangés. Les droits distants de `service_role` restent identiques. |
| `20261210090000` · CAT05 | Appliquer avec `Invoke-Data04Step '20261210090000'` | Table des avis vide, RLS active, rôle de lecture et deux RPC conformes. Aucune fixture ajoutée. |
| `20261210101000` · DATA04 ACL | Appliquer avec `Invoke-Data04Step '20261210101000'` | Les entrées de privilèges par défaut de `PUBLIC`, `anon` et `authenticated` sur les futures tables de `public` créées par `postgres` sont retirées. ACL existantes, défauts de `service_role` et rôles gérés inchangés. |
| `20261210102000` · DATA04 stock | Appliquer avec `Invoke-Data04Step '20261210102000'` | Seuls `product_id` et `inventory_code` sont insérables par `authenticated`, sous la politique admin. Aucune ligne modifiée. |
| `20261210143000` · Détail de réservation | Inscrire avec `Invoke-Data04Step '20261210143000'` | `get_my_reservation(uuid)` garde sa définition et les ACL distantes, sans `EXECUTE` pour `service_role`. |
| `20261210150000` · DATA04 contrôle | Appliquer avec `Invoke-Data04Step '20261210150000'` | Contrôle réussi. 13 versions actives enregistrées, avec `20261210103000` absent. Aucune ACL ni donnée modifiée par ce contrôle. |

Après **chaque opération**, comparer le journal attendu, les ACL et les empreintes des tables existantes aux relevés pris avant l’étape. Pour une inscription seule, seule l’entrée du journal doit changer. Pour une application SQL, les seuls écarts de catalogue admis sont ceux décrits dans le tableau. La table CAT05 nouvellement créée doit être vide. Toute variation de données ou de droits sans explication vérifiée impose un arrêt immédiat. En cas d’erreur CLI, relire l’état réel avant toute nouvelle autorisation. Aucun rejeu automatique, aucune réparation de rattrapage et aucun reset. Aucune commande distante d’écriture de ce plan n’a été exécutée.
