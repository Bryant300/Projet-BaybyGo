# RESA04 — Formulaire de réservation

## Fonctionnement actuel

Le formulaire reçoit :

- l’identifiant et le nom de l’article ;
- les dates de retrait et de retour ;
- la quantité disponible ;
- une fonction onReservation fournie par la page.

L’utilisateur saisit une quantité.
Après validation, le formulaire transmet à onReservation :
articleId, dateRetrait, dateRetour et quantite.

## Contrôles

- Dates obligatoires.
- Retrait à partir d’aujourd’hui.
- Retour strictement après le retrait.
- Quantité obligatoire, entière et supérieure ou égale à 1.
- Quantité ne dépassant pas le stock reçu.
- Aucune demande transmise si une vérification échoue.

## Dépendance

validationDates.ts a été récupéré depuis la branche RESA02.
Coordonner son intégration avec ce ticket pour conserver
une seule fonction commune.

## Vérifications effectuées

- Tests manuels des dates et des quantités.
- Transmission d’une demande valide à la page de test.
- Absence de transmission pour une quantité invalide.
- Compilation réussie.

## Travail restant

- Connecter le formulaire aux données réelles de la page produit.
- Utiliser la disponibilité correspondant à l’article et aux dates.
- Relier la demande au compte connecté.
- Enregistrer la réservation dans Supabase.
- Gérer l’attente, les erreurs et la confirmation de l’enregistrement.
- Revérifier les données et le stock côté serveur.
- Appliquer les styles communs.

## Limite actuelle

Aucune réservation n’est enregistrée.
Le test dans App.tsx utilise des données fictives.
