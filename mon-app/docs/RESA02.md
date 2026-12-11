# RESA02 – Sélecteur de dates sur la fiche produit

## Rôle

Permettre de choisir ou de modifier la période de location directement
sur la fiche d’un produit, et de voir aussitôt le stock disponible.

## Fonctionnement

- ProductAvailability.tsx affiche un formulaire (retrait, retour) au-dessus
  de l’état de disponibilité. Les champs sont en date et heure, heure de Bruxelles.
- La validation reprend readRentalPeriod (rentalPeriod.ts), comme le catalogue :
  retrait futur, retour après le retrait.
- Les dates sont écrites dans l’adresse de la fiche
  (?retrait=…&retour=…) sans ajouter d’entrée à l’historique.
  Un lien de fiche peut donc être partagé avec ses dates.
- Les dates de l’adresse passent avant celles envoyées par le catalogue.
  Sans dates dans l’adresse, on reprend la recherche faite dans le catalogue.
- Le stock se recalcule dès que les dates de l’adresse changent
  (fetchProductAvailability, voir RESA03).
- Le style est dans ProductAvailability.css, classes product-availability\_\_\*.

## Tests manuels

- Fiche sans dates : message « Choisissez vos dates… ».
- Clic sur Vérifier avec des champs vides : message de saisie.
- Retour avant le retrait : message d’erreur de readRentalPeriod.
- Dates valides : le stock s’affiche et l’adresse contient les dates.
- Rechargement de la page : dates et stock restent affichés.

## Limites connues

- Le lien « Retour au catalogue » garde les filtres du catalogue d’origine,
  pas les dates modifiées sur la fiche.
- Ce composant ne réserve rien : la réservation relève de RESA04.
