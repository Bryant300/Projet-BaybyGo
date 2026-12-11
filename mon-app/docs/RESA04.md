# RESA04 – Réservation depuis la fiche produit

## Rôle

Permettre à une famille connectée de réserver un produit pour la période
choisie sur sa fiche (voir RESA02), sans passer par le panier.

## Fonctionnement

- ReservationForm.tsx s’affiche sous l’état de disponibilité quand la période
  est valide, que le stock est positif et qu’une personne est connectée.
  Sans connexion, un message invite à utiliser le bouton « Mon compte ».
- Le formulaire demande la quantité (limitée au stock disponible), un message
  facultatif pour l’agence et l’acceptation des conditions générales.
- reservationService.ts appelle la fonction SQL create_booking
  (supabase.rpc). Elle lit l’identité dans le jeton de connexion, choisit les
  exemplaires libres, calcule le prix par jour et crée la réservation.
- Une quantité de N est envoyée sous la forme de N fois l’identifiant du produit.
- Les messages d’erreur de la base (stock insuffisant, dates invalides,
  connexion obligatoire, conditions refusées) sont traduits en français.
- Après la confirmation, la fiche affiche la référence (BG-…), la durée et le
  total, avec un lien vers « Mes réservations ». Le stock affiché est recalculé.
- Le style est dans ReservationForm.css, classes reservation-form\_\_\*.

## Tests manuels

- Sans connexion : message d’invitation à se connecter, pas de formulaire.
- Produit indisponible : ni formulaire ni message de connexion.
- Connecté, conditions non cochées : message d’erreur, aucun appel à la base.
- Connecté, réservation valide : confirmation avec référence et total,
  puis stock diminué après actualisation.
- La réservation apparaît dans « Mes réservations ».

## Limites connues

- create_booking confirme la réservation immédiatement : il n’y a ni paiement
  ni validation par l’agence dans ce ticket.
- Un seul produit par réservation. Le panier (set_cart_dates,
  set_cart_item_quantity, checkout_cart) n’est pas utilisé ici.
- Aucun bouton d’annulation côté famille.
- La case des conditions générales n’est pas liée à une page de conditions.
- Les tests créent de vraies réservations dans la base partagée.
