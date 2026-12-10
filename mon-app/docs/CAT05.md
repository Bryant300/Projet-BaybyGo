# CAT05 — Avis clients

Le catalogue affiche les avis publiés sur la fiche produit. Le composant d’accueil dynamique est prêt à être intégré avec Bryan dans le cadre d’ACCUEIL03. [Ticket CAT05 dans Trello](https://trello.com/c/O5GoTqPv)

## Architecture

- `src/features/avis/components/RatingStars.tsx` affiche cinq étoiles à remplissage proportionnel. Le nombre sur cinq est annoncé une seule fois par carte et affiché en texte dans le résumé.
- `ReviewCard` affiche la note, le commentaire en texte simple et la date. La date est affichée au format belge, dans le fuseau de Bruxelles. La carte ne récupère aucune information de profil.
- `ReviewSummary` affiche la moyenne arrondie à un chiffre après la virgule et le total publié. `ProductReviews` affiche cinq avis par page, par date décroissante puis par identifiant décroissant pour départager les dates identiques. La note et les commentaires ont chacun leur état d’erreur et leur bouton de reprise.
- `reviewService.ts` réutilise le client Supabase existant et appelle les deux fonctions de lecture CAT05. `useReviewRequest.ts` annule les requêtes obsolètes et permet de réessayer un chargement.
- La fiche rend `ProductReviews` après les caractéristiques. La galerie, les informations de disponibilité et les emplacements de tarification restent gérés par la fiche existante.

## Schéma et droits

La migration `supabase/migrations/20261210090000_cat05_product_reviews.sql` s’applique après le schéma Baby GO. Elle crée `public.product_reviews` avec un UUID, une référence vers `products.id`, une référence vers `profiles.id`, une note entière entre 1 et 5, un commentaire de 1 à 2 000 caractères avec au moins un caractère hors espace blanc, une date et un état de publication désactivé par défaut. Les références suppriment les avis associés si le produit ou le profil est supprimé. Les index couvrent les références et les parcours des avis publiés par produit et par date.

Les rôles `anon` et `authenticated` n’ont aucun droit direct sur `public.product_reviews`, même colonne par colonne. Ils exécutent `list_published_product_reviews`, qui renvoie uniquement l’identifiant de l’avis, la note, le commentaire et la date, et `get_product_review_summary`, qui renvoie la moyenne et le total. La lecture serveur `service_role` reste hors du client React. Vérifier le texte des commentaires avant publication pour éviter d’y diffuser des informations personnelles.

Les deux fonctions statiques `SECURITY DEFINER` appartiennent à `cat05_review_reader`, un rôle dédié `NOLOGIN` et `NOBYPASSRLS`, distinct du propriétaire de la table. Chaque fonction fixe `search_path` à `''` et qualifie ses relations SQL. Le droit `EXECUTE` est accordé à `anon` et `authenticated` sans délégation. Les droits implicites de `PUBLIC` sont retirés. `service_role` gère les lignes directement via les droits de la table.

Le rôle de lecture hérite des droits d’`anon` sur le catalogue, soumis à ses règles existantes. Il ne peut lire ni `author_id`, ni les profils, ni `auth.users`. La politique CAT05 filtre les avis publiés des produits et catégories actifs, y compris si l’appel vient d’un compte administrateur. La moyenne couvre tous les avis visibles du produit et vaut `null` lorsque le total est nul. Le commentaire reste du texte libre et doit être vérifié avant publication.

Une réservation est liée au profil via `reservations.user_id`. Les lignes de réservation référencent des exemplaires via `reservation_items.product_unit_id`, puis `product_units.product_id` donne l’article. Ce chemin pourra servir à vérifier l’éligibilité au dépôt une fois les règles métier validées.

## Raccordement à l’accueil avec Bryan

1. Après coordination, remplacer l’import de `Testimonials` dans `src/features/accueil/HomePage.tsx` par `import HomeTestimonials from '../avis/components/HomeTestimonials'`.
2. À la même place dans `.home-page`, remplacer `<Testimonials />` par `<HomeTestimonials />`. Le composant utilise les classes et les illustrations déjà présentes et reprend les boutons du carrousel mobile. Il affiche les trois derniers avis publiés, sans seuil de note ni sélection éditoriale.
3. Vérifier l’affichage avec une, deux et trois entrées, ainsi que l’état vide et le bouton de reprise. Garder les styles d’ACCUEIL03 de Bryan comme référence.

## Vérification locale

Utiliser une instance locale dédiée ou jetable dont le schéma Baby GO est initialisé. Les commandes suivantes s’exécutent depuis `mon-app`. Adapter le port et les identifiants à l’instance locale. L’adresse ci-dessous correspond au port Supabase local habituel.

```powershell
psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/migrations/20261210090000_cat05_product_reviews.sql
psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f tests/cat05-reviews.sql
```

Le script de test crée des avis clairement fictifs dans une transaction annulée à la fin. Il vérifie les notes, la moyenne décimale, le cas sans avis et le filtrage par la RLS. Il contrôle aussi le propriétaire des fonctions, `SECURITY DEFINER`, `search_path`, les droits `EXECUTE`, l’absence d’accès aux données d’auteur et la résistance à une table temporaire homonyme. Il tente la lecture directe et les opérations `INSERT`, `UPDATE` et `DELETE` sous `anon`, avec refus attendu. Réserver l’exécution à la base locale.

Pour un essai du rendu, utiliser une instance locale ou intercepter les réponses `/rest/v1/rpc/list_published_product_reviews` et `/rest/v1/rpc/get_product_review_summary` dans le navigateur. Prévoir au moins six commentaires, une moyenne décimale, un texte long, une réponse vide et une erreur réseau. Tester la pagination au clavier, le retour de focus au titre, l’annonce de la note et les boutons de reprise à 320, 390 et 1 440 px. Exécuter `npm run build`, `npm run lint` et `git diff --check`.

## Ordre et compatibilité au 10 décembre 2026

L’historique `supabase_migrations.schema_migrations` a été interrogé via Supabase CLI en lecture seule. La présence d’un objet est un indice d’installation. L’équivalence complète avec le fichier versionné reste à confirmer lorsque la version manque.

| Migration versionnée | Historique distant | Objets constatés sur BabyGo |
| --- | --- | --- |
| `20261208213000` COM06 | Inscrite | Fonction de garde présente lors de l’audit |
| `20261209120000` STOCK04 | Absente | Fonction `retire_product_unit` absente |
| `20261209173000` AUTH02 | Absente | Déclencheur `protect_profile_role` présent |
| `20261209200000` AGENCE02 | Absente | Table `calendar_notes` et politique de suppression présentes |
| `20261209210000` SUIVI01 | Absente | Fonction `list_customers_for_admin` présente |
| `20261210090000` CAT05 | Absente | Table, deux fonctions et rôle dédiés absents |

CAT05 porte l’horodatage validé `20261210090000`, après SUIVI01. Pour le rejeu local sur une base vierge, charger le schéma initial `seed.sql`, puis COM06, STOCK04, AUTH02, AGENCE02, SUIVI01 et CAT05.

### Conflit AUTH02 et AGENCE02

Le contrôle global d’AUTH02 teste `has_table_privilege('authenticated', …, 'DELETE')` sur les tables publiques, sans tenir compte de la RLS. AGENCE02 accorde `DELETE` sur `public.calendar_notes` à `authenticated`. Sa politique `Admin delete calendar notes` filtre ensuite les demandes via `babygo_security.is_admin()`. Une famille ne peut donc supprimer aucune note. Le rejeu d’AUTH02 après AGENCE02 s’arrête néanmoins avec `Droit DELETE inattendu sur public.calendar_notes`. Le rejeu sur une base vierge passe dans l’ordre versionné, AUTH02 précédant AGENCE02. CAT05 ne modifie aucun des deux scripts.

### Plan de réconciliation à valider avant déploiement

1. Confirmer le projet cible, renouveler l’inventaire en lecture seule et disposer d’un point de restauration approuvé avant toute action distante. Vérifier également l’état du schéma initial.
2. Comparer les définitions distantes aux fichiers versionnés. Pour AUTH02, inspecter le déclencheur, sa fonction et les droits des profils. Pour AGENCE02, comparer la table, les contraintes, les index, le déclencheur, les droits et les politiques. Pour SUIVI01, comparer la signature, le corps, le propriétaire, `search_path` et les droits de la fonction.
3. Faire arbitrer par les responsables d’AUTH02 et AGENCE02 si la suppression des notes sous RLS constitue une exception admise ou doit passer par un autre mécanisme. Préparer une migration de suivi pour toute correction approuvée. Rejouer les tests des deux tickets sur une copie locale du schéma cible.
4. Soumettre une réconciliation séparée de l’historique pour les seules versions prouvées équivalentes. Une migration déjà installée et équivalente pourra être inscrite comme appliquée après autorisation. Traiter les écarts de définition par une correction revue. Pour STOCK04, contrôler aussi sa fonction de restauration et ses préconditions, puis prévoir l’application de la migration si son absence est confirmée. Garder COM06 comme entrée existante et CAT05 comme migration à appliquer.
5. Une fois l’historique cohérent, comparer à nouveau les versions et faire autoriser explicitement le déploiement de CAT05. Vérifier ensuite les deux fonctions en visiteur et en compte authentifié, le filtrage des avis masqués, les refus d’écriture, le calendrier admin et l’accès à SUIVI01. La publication d’avis réels suppose un contrôle du contenu libre.

Le plan est préparé pour validation. Aucune réparation de l’historique, application de migration ou réinitialisation distante n’a été exécutée.

## Décisions métier ouvertes

- Définir quels clients peuvent déposer un avis, notamment la nécessité d’une réservation terminée et le nombre d’avis autorisé par réservation ou par article.
- Déterminer le circuit de modération, les données éventuellement affichables de l’auteur, la conservation en cas de suppression de compte et les critères de sélection éditoriale sur l’accueil.
- Coordonner l’intégration de l’accueil et autoriser séparément l’application de la migration au projet distant.
