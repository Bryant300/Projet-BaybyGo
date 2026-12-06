export function validateDates(dateRetrait: string, dateRetour: string): string {
  // Vérifie si les dates sont vides
  if (dateRetrait === "") {
    return "Choisissez une date de retrait.";
  }
  if (dateRetour === "") {
    return "Choisissez une date de retour.";
  }
  // Initie la date actuelle pour la comparaison
  const maintenant = new Date();

  const annee = maintenant.getFullYear();
  const mois = String(maintenant.getMonth() + 1).padStart(2, "0");
  const jour = String(maintenant.getDate()).padStart(2, "0");

  const aujourdhui = `${annee}-${mois}-${jour}`;
  /* Vérifie si la date de retrait est dans le passé,si la date de retour est avant la date de retrait et si les dates ne sont pas identiques*/

  if (dateRetrait < aujourdhui) {
    return "La date de retrait ne peut pas être dans le passé.";
  }
  if (dateRetour === dateRetrait) {
    return "La date de retour doit être différente de la date de retrait.";
  }

  if (dateRetour < dateRetrait) {
    return "La date de retour doit être après la date de retrait.";
  }
  return "";
}
