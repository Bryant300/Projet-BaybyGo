# Illustrations du catalogue Baby GO

Le lot IMA-01 couvre les 8 produits et les 10 catégories déclarés dans `supabase/migrations/seed.sql`.

Les 24 visuels produit de la version initiale ont été créés avec le générateur d’images intégré, d’après les silhouettes publiques des fabricants. Les coloris sont indicatifs. Le jeu de données renseigne seulement la famille pour l’Omni et le Next2Me. Le Fox 5 est illustré en nacelle et la YOYO² en configuration assise 6+. Les scènes montrent des articles vides. Les [prompts initiaux](IMA-01-prompts.md) documentent la direction artistique.

La version 2 reprend les mêmes vues produit en retirant la mention incrustée, située sous l’équipement. Les catégories utilisent le ZIP `ima-01-10-images.zip` fourni pour ce ticket. La mention sous l’image Accessoires a également été retirée. Le ZIP n’indique pas de provenance détaillée pour les neuf autres illustrations de catégorie. Le catalogue et les fiches affichent la note « Visuels illustratifs, non contractuels. » Les textes alternatifs produit décrivent le sujet et l’angle ou le décor. Les vignettes de catégorie sont décoratives pour les lecteurs d’écran, car chaque bouton porte déjà le nom de sa catégorie.

## Sources des catégories

| Fichier du ZIP | Catégorie | Fichier WebP v2 |
| --- | --- | --- |
| `1.png` | Transats | `transats-v2.webp` |
| `2.png` | Portage | `portage-v2.webp` |
| `3.png` | Sièges auto | `sieges-auto-v2.webp` |
| `4.png` | Lits | `lits-v2.webp` |
| `5.jpeg` | Poussettes | `poussettes-v2.webp` |
| `6.png` | Chaises hautes | `chaises-hautes-v2.webp` |
| `7.png` | Sport | `sport-v2.webp` |
| `8.png` | Jeux | `jeux-v2.webp` |
| `9.png` | Bain | `bain-v2.webp` |
| `10_accessoires_bebe_aux_teintes_douces.png` | Accessoires | `accessoires-v2.webp` |

Les catégories sont livrées sur des toiles carrées de 640 px, avec un cadrage proportionnel. Les neuf visuels PNG conservent leur transparence et la source JPEG conserve son fond opaque. Les produits gardent une largeur de 1 024 px et leur pleine silhouette. Le WebP sans perte est utilisé pour les vues produit qui tiennent sous la limite du bucket. Deux vues en situation plus détaillées sont encodées directement depuis leur PNG d’origine en qualité 92 pour tenir sous 512 Kio.

## Publication Supabase

Les fichiers courants sont dans `supabase/ima-01/illustrations-v2`. Les fichiers de la première publication sont dans `supabase/ima-01/illustrations`. Garder ces fichiers locaux et leurs objets Storage jusqu’à validation finale.

1. Réutiliser le bucket `catalogue-ima-01` en lecture publique, limité à `image/webp` et à 512 Kio par fichier, avec écriture réservée aux opérateurs autorisés. Pour une base neuve, la procédure historique ci-dessous installe d’abord la version initiale.
2. Téléverser les 34 WebP v2 en conservant les répertoires `products` et `categories` à la racine du bucket. Désactiver l’écrasement. Vérifier les 34 URL publiques et le contenu avant de changer les associations.
3. Dans `supabase/ima-01/revise-illustrations-v2.sql`, remplacer uniquement l’origine factice dans la ligne `SET LOCAL ima01.project_url` par l’origine publique du projet, sans barre oblique finale. Exécuter le script avec un rôle autorisé.
4. Vérifier les dix catégories et l’ordre des trois vues sur chaque fiche. Les trois suffixes historiques sont conservés dans les noms pour assurer leur correspondance avec les fichiers v1.

| Vue | Suffixe versionné | `sort_order` | `is_primary` |
| --- | --- | --- | --- |
| En situation | `-situation-v2.webp` | 0 | vrai |
| Sur fond neutre | `-principale-v2.webp` | 1 | faux |
| Alternative | `-alternative-v2.webp` | 2 | faux |

La transaction vérifie les objets Storage et les associations attendues. Elle met à jour les 24 lignes existantes de `public.product_images` et les dix URL de `public.categories`. Une nouvelle exécution avec les mêmes fichiers conserve les mêmes liens et ne crée aucune ligne.

### Première publication sur une base neuve

Créer le bucket avec les paramètres ci-dessus, publier les 34 fichiers de `supabase/ima-01/illustrations`, puis exécuter `supabase/ima-01/link-illustrations.sql` avec l’origine renseignée dans son paramètre `SET LOCAL`. Appliquer ensuite la procédure v2.

## Références visuelles des modèles

- CYBEX Cloud T. [Fiche CYBEX](https://www.cybex-online.com/en/be/p/10103686.html)
- Stokke Tripp Trapp. [Fiche Stokke](https://support.stokke.com/hc/en-us/articles/44348332711825-General-info-Tripp-Trapp-Chair)
- BabyBjörn Travel Crib Light. [Catalogue BabyBjörn](https://www.babybjorn.com/products/baby-cradle-and-travel-crib/)
- Bugaboo Fox 5. [Fiche Bugaboo](https://www.bugaboo.com/us-en/strollers/bugaboo-fox-5/bugaboo-fox-5-complete-us-black-midnight-black-midnight-black-100051042.html)
- Ergobaby Omni. [Fiche Ergobaby Omni Classic](https://ergobaby.com/en-us/products/omni-classic-baby-carrier)
- Maxi-Cosi Pearl 360. [Manuel Maxi-Cosi](https://images.maxi-cosi.com/dorel-public-storage-prod/manuals/MC8045_CRS_Pearl360_UM_LR.pdf)
- Chicco Next2Me. [Gammes Chicco](https://www.chicco.co.uk/cribs)
- BABYZEN YOYO². [Historique des modèles Stokke](https://support.stokke.com/hc/fr-fr/articles/45371116881041-Versions-compatibilit%C3%A9-Stokke-YOYO)