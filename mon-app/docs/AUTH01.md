# AUTH01 — Connexion, inscription, rôles et session

**Autrice :** Yuliia
**Maquettes Figma :** « Login », « Sign up » (modale) et « Clients' space » (lien Déconnexion)

## Critères du ticket

| Critère | Statut |
|---|---|
| Formulaire d'inscription famille : e-mail, mot de passe et messages d'erreur | ✅ |
| Formulaire de connexion : identifiants vérifiés avec Supabase Auth, erreur si incorrects | ✅ |
| Relier le compte à son profil : identifiant et rôle (famille ou admin) | ✅ |
| Accès au bon espace après connexion et session conservée entre les pages | ✅ |
| Déconnexion pour fermer la session | ✅ |
| Compte admin fictif préparé par une procédure réservée | ✅ `docs/AUTH01-admin-fictif.sql` |

## Fichiers

```
src/features/auth/
├── AuthModal.tsx            ← bouton compte + modale « Se connecter / Créer un compte »
├── AuthModal.css
├── AccountMenu.tsx          ← menu du bouton compte quand on est connecté (espace + déconnexion)
├── AccountMenu.css
├── AuthProvider.tsx         ← garde la session et charge le profil (rôle)
├── useAuth.ts               ← contexte, hook useAuth(), spaceForRole()
└── services/authService.ts  ← seul fichier qui appelle Supabase Auth
docs/AUTH01.md               ← ce document
docs/AUTH01-admin-fictif.sql ← procédure réservée : créer un admin de test
```

Fichiers partagés modifiés (changements minimes, marqués `AUTH01`) :
- `components/layout/Header.tsx` : prop optionnelle `account` ;
- `components/layout/PublicLayout.tsx` : transmet `account` au Header ;
- `App.tsx` : `account={<AuthModal />}`, et l'application est entourée de `<AuthProvider>`.

## Fonctionnement

### Inscription (famille)
- Les champs sont Prénom, Nom, E-mail et Mot de passe (8 caractères minimum), avec une case RGPD obligatoire.
- L'inscription passe par `supabase.auth.signUp`. Le trigger `handle_new_user` crée la ligne `profiles` avec le rôle par défaut **`customer`** : on ne peut jamais devenir admin en s'inscrivant.
- Si la confirmation par e-mail est activée, le message « Votre compte est presque prêt ! » s'affiche. Sinon, la modale se ferme et l'utilisateur est redirigé vers `/compte`.

### Connexion
- La vérification se fait avec `supabase.auth.signInWithPassword`. Les erreurs sont traduites en français, par exemple « E-mail ou mot de passe incorrect. ».
- Une fois connecté, le **profil** est lu (`id`, `role`, `first_name`) grâce à la policy « Read own profile ».
- Redirection vers le bon espace (`spaceForRole`) :
  - `admin` → `/stock` (espace administration, `NavigationAdmin`) ;
  - `customer` (famille) → `/compte`.

### Session conservée
- `AuthProvider` entoure toute l'application. Il écoute `supabase.auth.onAuthStateChange`, qui renvoie aussi la session sauvegardée au démarrage.
- La session survit aux changements de page et au rechargement, car Supabase la stocke dans le navigateur.
- Dans n'importe quel composant, `useAuth()` donne `{ session, profile, loading, signOut }`.

### Header et déconnexion
- **Déconnecté**, l'icône compte ouvre la modale.
- **Connecté**, l'icône ouvre un menu avec « Bonjour Camille ! », un badge *Admin* si besoin, un lien **Mon espace** ou **Espace administration** et le bouton **Se déconnecter**.
- La déconnexion appelle `supabase.auth.signOut()` puis ramène à l'accueil.
- Le menu utilise l'attribut natif `popover` : il n'est pas coupé par le header (`overflow: clip`) et se ferme au clic extérieur ou avec Échap.

### Compte admin fictif
Voir **`docs/AUTH01-admin-fictif.sql`**. La procédure se fait en deux étapes, réservées aux personnes ayant accès au dashboard Supabase :
1. créer l'utilisateur dans Authentication → Users (« Auto Confirm User ») ;
2. exécuter le script SQL qui passe son `role` à `admin`.

La colonne `role` n'est pas modifiable depuis l'application : seuls first_name, last_name, phone et avatar_url le sont pour un utilisateur connecté. Aucun mot de passe ne doit être écrit dans Git.

## Configuration Supabase
1. Authentication → URL Configuration → **Redirect URLs** : ajouter `http://localhost:5173` et l'adresse du site en ligne.
2. Authentication → Email → **Confirm email** : si l'option est activée, l'inscription envoie un e-mail de confirmation qui ramène à l'accueil.
3. `.env` : renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.

## Vérifications effectuées
- Compilation (`npm run build`) et lint (`npm run lint`) réussis.
- La modale s'ouvre, les erreurs de validation s'affichent et la case RGPD est obligatoire.
- Avec un Supabase simulé :
  - la session est restaurée après rechargement et conservée en changeant de page ;
  - le rôle `admin` affiche « Espace administration » et mène à `/stock` ;
  - le rôle `customer` affiche « Mon espace » et mène à `/compte` ;
  - « Se déconnecter » ferme la session, ramène à `/` et réaffiche le bouton de connexion.

## Hors périmètre (tickets suivants)
- Le **blocage** des pages admin pour les non-admins côté React. Les actions sensibles sont déjà refusées par la base grâce à `is_admin()`.
- Le contenu de l'espace famille `/compte` (Mes réservations, etc.).
- « Mot de passe oublié ? », qui reste uniquement visuel pour l'instant.
- Le lien vers la page politique de confidentialité.
