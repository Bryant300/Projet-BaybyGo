type AvailabilityStatusProps = {
  quantiteDisponible: number | null;
  chargement?: boolean;
  erreur?: string;
};

function AvailabilityStatus({
  quantiteDisponible,
  chargement = false,
  erreur = "",
}: AvailabilityStatusProps) {
  // Affiche l’attente pendant une vérification
  if (chargement) {
    return <p>Vérification de la disponibilité en cours…</p>;
  }
  // Affiche si il y a une erreur
  if (erreur !== "") {
    return <p role="alert">{erreur}</p>;
  }
  // Aucun résultat de disponibilité n’a encore été fourni
  if (quantiteDisponible === null) {
    return <p>Choisissez vos dates pour vérifier la disponibilité.</p>;
  }
  // Le résultat indique qu’aucun exemplaire n’est disponible
  if (quantiteDisponible <= 0) {
    return <p>Aucun exemplaire disponible pour ces dates.</p>;
  }
  return (
    <p>
      {quantiteDisponible}{" "}
      {quantiteDisponible === 1
        ? "exemplaire disponible"
        : "exemplaires disponibles"}{" "}
      pour ces dates.
    </p>
  );
}
export default AvailabilityStatus;
