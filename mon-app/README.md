# Baby GO

Location de matériel de puériculture à Bruxelles : catalogue, réservation en ligne, espace famille et administration de l’agence.

Stack : React 19, TypeScript, Vite, React Router et Supabase (PostgreSQL avec RLS, Auth, Edge Functions). Les e-mails passent par Brevo, côté serveur uniquement.

## Démarrer

```bash
npm ci
npm run dev
```

Créer un fichier `.env.local`, qui n’est pas versionné, avec la clé **publique** du projet Supabase :

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Aucune clé serveur, aucun jeton du mailer et aucune clé Brevo ne doit apparaître dans le frontend ou dans Git.

Guides :

- installation pas à pas : `docs/installation.md`, branche TECH02 de Bryan, à fusionner ;
- base Supabase locale et migrations : [docs/DATA04-installation-locale.md](docs/DATA04-installation-locale.md).

## Vérifier

```bash
npm run build
npm run lint
git diff --check
```

- Tests SQL (base locale uniquement) : voir `tests/`.
- Tests des Edge Functions : voir [docs/mailer.md](docs/mailer.md).
- État des tickets, tests exécutés, migrations à appliquer et scénario de démonstration : [docs/FINALISATION.md](docs/FINALISATION.md).
