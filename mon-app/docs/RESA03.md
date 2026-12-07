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

## Travail restant

- Relier le composant aux dates et à l’article sélectionnés.
- Récupérer la disponibilité réelle depuis Supabase.
- Effacer l’ancien résultat lorsque les critères changent.
- Intégrer les styles communs du projet.

Les simulations utilisent des données fictives.
Ce composant affiche un résultat : il ne réserve aucun exemplaire.
