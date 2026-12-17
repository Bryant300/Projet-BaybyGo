import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { publicPaths } from "../../../components/layout/publicNavigation";
import {
  createBooking,
  type CreatedBooking,
} from "../services/reservationService";
import "./ReservationForm.css";
type ReservationFormProps = {
  productId: string;
  startAt: string;
  endAt: string;
  maxQuantity: number;
  onBooked?: () => void;
};

const prix = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

function ReservationForm({
  productId,
  startAt,
  endAt,
  maxQuantity,
  onBooked,
}: ReservationFormProps) {
  const [quantite, setQuantite] = useState(1);
  const [notes, setNotes] = useState("");
  const [conditions, setConditions] = useState(false);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [reservation, setReservation] = useState<CreatedBooking>();

  async function envoyer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!conditions) {
      setErreur("Vous devez accepter les conditions générales.");
      return;
    }

    setErreur("");
    setEnvoiEnCours(true);
    try {
      const creee = await createBooking({
        startAt,
        endAt,
        productId,
        quantity: quantite,
        termsAccepted: conditions,
        customerNotes: notes,
      });
      setReservation(creee);
      onBooked?.();
    } catch (e) {
      setErreur(
        e instanceof Error
          ? e.message
          : "La réservation a échoué. Veuillez réessayer.",
      );
    } finally {
      setEnvoiEnCours(false);
    }
  }

  if (reservation) {
    return (
      <div role="status" className="reservation-form reservation-form--done">
        <p>
          Réservation confirmée : <strong>{reservation.reference}</strong>
        </p>
        <p>
          {reservation.rentalDays} jour{reservation.rentalDays > 1 ? "s" : ""} ·
          total {prix.format(reservation.totalPrice)}
        </p>
        <Link to={publicPaths.compte}>Voir mes réservations</Link>
      </div>
    );
  }

  return (
    <form className="reservation-form" onSubmit={envoyer}>
      <fieldset disabled={envoiEnCours}>
        <legend>Réserver ces dates</legend>
        <label className="reservation-form__field">
          Quantité
          <select
            value={quantite}
            onChange={(event) => setQuantite(Number(event.target.value))}
          >
            {Array.from({ length: maxQuantity }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="reservation-form__field">
          Message pour l’agence (facultatif)
          <textarea
            value={notes}
            maxLength={500}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        <label className="reservation-form__terms">
          <input
            type="checkbox"
            checked={conditions}
            onChange={(event) => setConditions(event.target.checked)}
          />
          J’accepte les conditions générales
        </label>
        <button type="submit" className="reservation-form__submit">
          {envoiEnCours ? "Réservation en cours…" : "Réserver"}
        </button>
        {erreur && (
          <p role="alert" className="reservation-form__error">
            {erreur}
          </p>
        )}
      </fieldset>
    </form>
  );
}

export default ReservationForm;
