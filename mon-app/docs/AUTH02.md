# AUTH02 — Protéger les données selon le compte et le rôle

**Autrice :** Yuliia

## Critères du ticket

| Critère | Où |
|---|---|
| Définir les permissions de chaque table (lire, ajouter, modifier, supprimer) | tableau ci-dessous |
| Configurer les règles RLS dans Supabase | RLS du schéma (`seed.sql`), vérifiée automatiquement par la migration AUTH02 |
| Vérifier l'identité et le rôle côté serveur, sans faire confiance au formulaire | fonctions SQL avec `auth.uid()` et `is_admin()` (voir plus bas) |
| Empêcher une famille de devenir admin | droits sur colonnes + **trigger AUTH02** `protect_profile_role` |
| Tester les accès autorisés et interdits avec des comptes fictifs | `docs/AUTH02-tests-acces.sql` (31 tests) |

## Fichiers

```
supabase/migrations/20261209173000_auth02_protection_role.sql  ← trigger + vérifications automatiques
docs/AUTH02-tests-acces.sql                                     ← tests avec comptes fictifs (annulés à la fin)
docs/AUTH02.md                                                  ← ce document
```
Aucun fichier React ni aucune table existante n'a été modifié.

## Comment c'est protégé (3 niveaux)

1. **Droits PostgreSQL (GRANT).** Ils définissent ce que l'API peut tenter : quelle table et quelle colonne. Par exemple, la colonne `role` n'est jamais modifiable, et aucune table n'a de droit `DELETE`.
2. **RLS (Row Level Security).** Ce sont des règles ligne par ligne : chacun ne voit et ne modifie que **ses** lignes (`user_id = auth.uid()`), sauf l'admin (`babygo_security.is_admin()`).
3. **Fonctions serveur (`SECURITY DEFINER`).** Les opérations sensibles (réserver, annuler, remettre le matériel, rembourser…) passent par des fonctions SQL. Elles lisent l'identité dans le **jeton de connexion** (`auth.uid()`) et ne reçoivent **jamais** de `user_id` ou de rôle depuis le formulaire.

> Les pages React peuvent masquer des boutons, mais la vraie protection est dans la base : même une requête envoyée « à la main » avec la clé publique est refusée.

## Permissions par table

✅ autorisé · ❌ interdit · ⚙️ seulement via une fonction serveur

| Table | Visiteur (non connecté) | Famille (`customer`) | Admin |
|---|---|---|---|
| `profiles` | ❌ | lire **son** profil ; modifier prénom, nom, téléphone, avatar ; **jamais le rôle** | lire tous les profils ; rôle modifiable **uniquement** via le SQL Editor |
| `categories` | lire les actives | lire les actives | lire toutes, ajouter, modifier |
| `products` | lire les actifs | lire les actifs | lire tous, ajouter, modifier |
| `product_images` | lire (produits actifs) | lire (produits actifs) | lire, ajouter, modifier |
| `product_units` (stock) | ❌ | ❌ | lire ; modifier code, n° de série, notes, date d'achat ; statut ⚙️ |
| `maintenance_records` | ❌ | ❌ | lire ; ⚙️ `open_maintenance`, `start_maintenance`, `complete_maintenance`, `confirm_cleaning` |
| `carts`, `cart_items` | ❌ | lire **son** panier ; ⚙️ `get_or_create_cart`, `set_cart_dates`, `set_cart_item_quantity`, `clear_cart`, `checkout_cart` | comme une famille (son propre panier) |
| `reservations`, `reservation_items` | ❌ | lire **les siennes** ; ⚙️ `create_booking`, `checkout_cart`, `cancel_booking` | lire toutes ; ⚙️ `confirm_pickup`, `confirm_return` |
| `rental_extensions` | ❌ | lire **les siennes** ; ⚙️ `request_extension`, `cancel_extension` | lire toutes ; ⚙️ `approve_extension`, `reject_extension` |
| `deposits` (cautions) | ❌ | lire **les siennes** | lire toutes ; ⚙️ `create_deposit`, `confirm_deposit_receipt`, `settle_deposit`, `cancel_deposit` |
| `payments` | ❌ | lire **les siens** | lire tous |

- **Paiements** : `create_payment`, `confirm_payment`, `fail_payment`, `refund_payment` et `create_extension_payment` sont réservés au serveur (`service_role`). Ni une famille ni un admin ne peuvent les appeler depuis le navigateur.
- **Suppression** : **personne** ne peut supprimer de ligne depuis l'application. On désactive (`is_active = false`) ou on change le statut (`cancelled`), ce qui garde l'historique.

## Empêcher une famille de devenir admin

| Tentative | Ce qui la bloque |
|---|---|
| Envoyer `role: "admin"` dans le formulaire d'inscription | `handle_new_user` crée le profil avec le rôle par défaut `customer` et ignore les métadonnées |
| `update profiles set role = 'admin'` depuis l'application | pas de droit `UPDATE` sur la colonne `role` |
| Créer un deuxième profil avec `role = 'admin'` | pas de droit `INSERT` sur `profiles` |
| Même chose après une **erreur de configuration** (droit accordé par erreur) | **trigger AUTH02** `protect_profile_role` : « Modification du role interdite » |

Seule une personne qui a accès au dashboard Supabase peut nommer un admin (voir `docs/AUTH01-admin-fictif.sql`).

## Vérifications automatiques (dans la migration)

La migration AUTH02 s'arrête avec une erreur si :
- une table `public` n'a pas la RLS activée ;
- l'API (`anon` / `authenticated`) a un droit `DELETE` sur une table ;
- un visiteur peut lire autre chose que `categories`, `products` ou `product_images` ;
- la colonne `role` est modifiable ou `profiles` est insérable par l'API ;
- le trigger `protect_profile_role` est absent.

## Appliquer et tester (personne ayant accès au dashboard Supabase)

1. Supabase → **SQL Editor** → coller et exécuter `supabase/migrations/20261209173000_auth02_protection_role.sql`.
2. Toujours dans le SQL Editor, coller et exécuter `docs/AUTH02-tests-acces.sql`.
   - Le script crée des comptes fictifs (famille A, famille B, admin, visiteur), lance 31 tests, affiche un tableau ✅ / ❌, puis **annule tout** (`ROLLBACK`).
   - Le message attendu est : `AUTH02 : 31 tests reussis sur 31`.

## Résultat des tests

Les tests ont été exécutés sur une copie locale du schéma (PostgreSQL + imitation de `auth.users` / `auth.uid()`) : **31 / 31 réussis**.

Sans la migration AUTH02, le test « reste bloquée même si un droit est accordé par erreur » **échoue**, ce qui prouve l'utilité du trigger.

Exemples de cas testés :
- un visiteur voit le catalogue mais pas les profils, les réservations ni le panier ;
- la famille A ne voit pas la réservation de la famille B, ne peut ni l'annuler ni réserver à sa place ;
- la famille A ne peut ni se donner le rôle admin, ni créer un profil, ni supprimer quoi que ce soit ;
- la famille A ne peut lancer ni une action admin (« Acces administrateur obligatoire ») ni un paiement ;
- le panier est toujours créé pour le compte connecté (`auth.uid()`) ;
- l'admin lit tous les profils et toutes les réservations, et modifie un prix, mais ne change pas un rôle depuis l'application.

## Hors périmètre
- **Masquer** les pages admin (`/stock`, `/produits`) aux familles dans React : c'est du confort d'affichage, la base refuse déjà leurs actions.
- Copier prénom et nom des métadonnées vers `profiles` à l'inscription : c'est une amélioration de `handle_new_user`, à voir avec l'équipe DATA.
