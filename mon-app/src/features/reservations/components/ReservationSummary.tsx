import PickupInstructions from "./PickupInstructions";

type ReservationSummaryProps = {
  statut: string;
  adresse: string;
  horaires: string;
  dateRetrait: string;
  numeroReservation: string;
  creneau?: string;
};

function ReservationSummary({
  statut,
  adresse,
  horaires,
  dateRetrait,
  numeroReservation,
  creneau,
}: ReservationSummaryProps) {
  return (
    <section className="reservation-summary">
      <h1>Récapitulatif de réservation</h1>

      {statut === "confirmee" ? (
        <>
          <p className="reservation-summary__message">
            Votre réservation est confirmée ! Retrouvez ci-dessous toutes les
            informations nécessaires pour récupérer votre matériel.
          </p>

          <PickupInstructions
            adresse={adresse}
            horaires={horaires}
            dateRetrait={dateRetrait}
            numeroReservation={numeroReservation}
            creneau={creneau}
          />
        </>
      ) : (
        <p>
          Les informations de retrait seront disponibles après confirmation.
        </p>
      )}
    </section>
  );
}

export default ReservationSummary;
