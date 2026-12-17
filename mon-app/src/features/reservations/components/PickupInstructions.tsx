import "./PickupInstructions.css";
import Footer from "../../../components/layout/Footer";
type PickupInstructionsProps = {
  adresse: string;
  horaires: string;
  dateRetrait: string;
  numeroReservation: string;
  creneau?: string;
};

function PickupInstructions({
  adresse,
  horaires,
  dateRetrait,
  numeroReservation,
  creneau,
}: PickupInstructionsProps) {
  return (
    <section className="pickup-instructions">
      <h2>Informations de retrait</h2>

      <div className="pickup-instructions__details">
        <div className="pickup-instructions__item">
          <span>Adresse de l'agence</span>
          <p>{adresse}</p>
        </div>

        <div className="pickup-instructions__item">
          <span>Horaires d'ouverture</span>
          <p>{horaires}</p>
        </div>

        <div className="pickup-instructions__item">
          <span>Date de retrait</span>
          <p>{dateRetrait}</p>
        </div>

        {creneau && (
          <div className="pickup-instructions__item">
            <span>Créneau de retrait</span>
            <p>{creneau}</p>
          </div>
        )}

        <div className="pickup-instructions__item">
          <span>Numéro de réservation</span>
          <p>{numeroReservation}</p>
        </div>
      </div>

      <div className="pickup-instructions__guide">
        <h3>Consignes de retrait</h3>

        <ol>
          <li>Présentez-vous à l'agence à la date prévue.</li>
          <li>Présentez votre numéro de réservation.</li>
          <li>Récupérez votre équipement auprès de notre équipe.</li>
        </ol>
      </div>
    </section>
    
  );
}

export default PickupInstructions;
