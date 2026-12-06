# RESA02 — Choix des dates de location

## Rôle des fichiers

- `src/features/reservations/components/DateSelector.tsx`
  Affiche les champs de retrait et de retour.
  Reçoit les dates et signale leurs changements à la page.

- `src/features/reservations/utils/validationDates.ts`
  Exporte la fonction `validateDates`.
  Vérifie les dates et renvoie un message d’erreur,
  ou une chaîne vide si les vérifications passent.

## Propriétés de DateSelector

| Propriété           | Type     | Utilité                                               |
| ------------------- | -------- | ----------------------------------------------------- |
| dateRetrait         | string   | Date de retrait au format AAAA-MM-JJ, ou chaîne vide. |
| dateRetour          | string   | Date de retour au format AAAA-MM-JJ, ou chaîne vide.  |
| onDateRetraitChange | Fonction | Reçoit la nouvelle date de retrait.                   |
| onDateRetourChange  | Fonction | Reçoit la nouvelle date de retour.                    |

La page qui utilise le composant conserve les dates avec useState.

DateSelector n’appelle pas automatiquement validateDates :
la page doit appeler cette fonction pour vérifier les dates.

## Règles actuellement implémentées

- Les deux dates sont obligatoires.
- Le retrait peut avoir lieu aujourd’hui ou plus tard.
- Le retour doit être strictement après le retrait.
- La date du jour est calculée selon l’heure locale de l’ordinateur.

## Limites actuelles

06/12/26 :

- Aucune vérification du stock.
- Aucun enregistrement de réservation.
- Styles communs et intégration dans les pages à réaliser.
- Les règles devront aussi être vérifiées côté serveur lors de la création réelle d’une réservation.
