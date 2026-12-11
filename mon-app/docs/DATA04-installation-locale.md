# Installer et faire évoluer Baby GO en local

Procédure candidate DATA04 à relire avec Bryan pour TECH02.

## Première installation

1. Démarrer Docker Desktop. Depuis `mon-app`, vérifier que la CLI indique la version testée avec `npx supabase --version` (3.5.0 pour DATA04). Pour un essai isolé, copier uniquement `supabase/config.toml`, `supabase/migrations/` et `supabase/seed.sql` dans un dossier de travail distinct. Donner à cette copie un `project_id` et des ports locaux propres. Les fichiers d’environnement, les métadonnées de liaison et les exports restent dans leurs emplacements d’origine.
2. Depuis le dossier choisi, lancer `npx supabase start`. La CLI initialise les composants Supabase, applique les 13 migrations horodatées jusqu’à `20261210150000`, puis charge `supabase/seed.sql`. Ce jeu fictif contient 10 catégories, 8 produits et 21 exemplaires. L’ancien contrôle `20261210103000` est conservé dans `supabase/data04/retired/` pour l’audit. Aucune importation SQL préalable n’est nécessaire. [Développement local Supabase](https://supabase.com/docs/guides/local-development)
3. Vérifier `npx supabase status`. Pour lancer aussi l’application, renseigner l’URL API locale (`VITE_SUPABASE_URL`) et la clé publique locale (`VITE_SUPABASE_ANON_KEY`) dans un fichier d’environnement ignoré par Git. Lancer `npm ci` puis `npm run dev`. Les comptes de test sont créés dans l’Auth locale. Ne pas copier la sortie de `supabase status` dans un rapport ou dans Git.

## Ajouter ou tester une migration

1. Utiliser un horodatage unique et travailler dans `supabase/migrations/`. Faire créer les objets applicatifs par `postgres`. Déclarer explicitement les ACL que la fonctionnalité requiert, activer la RLS pour les tables exposées et écrire les politiques par rôle. Garder les données fictives dans les seeds ou les tests et les opérations Storage à part.
2. Sur un environnement local qui contient déjà des données fictives, relever les versions et les données de contrôle avant la migration. Après avoir vérifié que la cible est locale, lancer `npx supabase migration up`, sans option `--remote`. Vérifier les nouvelles versions et comparer les mêmes données après la mise à niveau. Pour tester une installation vierge, démarrer une deuxième copie isolée sans volume applicatif existant.
3. Avec `psql` connecté explicitement à la base locale, exécuter les contrôles ci-dessous. Les tests utilisent des comptes fictifs et annulent leurs transactions. Le test du calendrier vérifie la désactivation réservée à l’admin, la conservation de la note et le refus du `DELETE` direct. Deux erreurs en sortie sont attendues lors des sondes de dérive. Elles correspondent au droit `DELETE` simulé et à une politique `UPDATE` concurrente. Le test doit terminer avec un code de sortie `0`.

   ```powershell
   psql -X -v ON_ERROR_STOP=1 -f docs/AUTH02-tests-acces.sql
   psql -X -v ON_ERROR_STOP=1 -f tests/cat05-reviews.sql
   psql -X -v ON_ERROR_STOP=1 -f tests/data04-permissions.sql
   psql -X -v ON_ERROR_STOP=1 -f tests/data04-calendar-options.sql
   npm run build
   npm run lint
   git diff --check
   ```

   Configurer l’hôte `127.0.0.1`, le port, la base et l’utilisateur en local, via les paramètres `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` ou via les options de `psql`. Utiliser le mécanisme de saisie du mot de passe de `psql` ou un fichier de mots de passe local protégé. Le numéro de port dépend de la copie isolée.

4. Documenter les droits et les refus attendus, la conservation des données et la restauration dans la revue d’équipe. Toute intervention sur l’historique d’un environnement partagé suit le plan de [DATA04](DATA04.md) et requiert une validation distincte.
