# RESA03 — Afficher la disponibilité pour les dates choisies

## Composant

src/features/reservations/components/AvailabilityStatus.tsx

## Propriétés

- quantiteDisponible : nombre d’exemplaires disponibles.
  null signifie que la disponibilité n’est pas encore connue.
- chargement : indique qu’une vérification est en cours.
  Valeur par défaut : false.
- erreur : message à afficher si la vérification échoue.
  Valeur par défaut : chaîne vide.

## Ordre d’affichage

1. Chargement en cours.
2. Erreur.
3. Invitation à choisir les dates si la quantité vaut null.
4. Indisponibilité si la quantité est inférieure ou égale à zéro.
5. Quantité disponible, avec accord singulier ou pluriel.

## Vérifications effectuées

- Affichage initial avec une quantité inconnue.
- Affichage pour 0, 1 et 3 exemplaires.
- Simulation du chargement puis d’un résultat.
- Simulation du chargement puis d’une erreur.
- Compilation réussie.

## Raccordement à la fiche produit

- ProductAvailability.tsx s’affiche dans l’emplacement renderAvailability
  de ProductDetailPage (branché dans App.tsx).
- Les dates sont celles choisies dans le catalogue (retrait, retour),
  transmises par l’état de navigation ou lues dans l’adresse de la fiche.
- La validation reprend readRentalPeriod (rentalPeriod.ts) :
  heure de Bruxelles, retrait futur, retour après le retrait.
- La quantité vient de fetchProductAvailability (catalogueService.ts),
  le même appel get_product_availability que le filtre du catalogue.
  fetchAvailableProductIds s’appuie désormais sur cette fonction.
- Un produit absent du résultat compte zéro exemplaire.
- Un résultat n’est affiché que pour l’article et la période qui l’ont produit.

## Travail restant

- Comparer catalogue et fiche sur le même produit et les mêmes dates.
- Ajouter un sélecteur de dates sur la fiche (RESA02, à refaire avec readRentalPeriod).
- Aligner RESA04 (validationDates.ts) sur readRentalPeriod :
  le formulaire travaille en dates seules, le catalogue en date et heure.

Ce composant affiche un résultat : il ne réserve aucun exemplaire.