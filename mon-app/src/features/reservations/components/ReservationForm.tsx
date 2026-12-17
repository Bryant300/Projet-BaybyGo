import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { publicPaths } from "../../../components/layout/publicNavigation";
import {
  createBooking,
  quoteBooking,
  type BookingQuote,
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
  const [code, setCode] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<{ key: string; value?: BookingQuote; error?: string }>();
  const key = JSON.stringify([productId, startAt, endAt, quantite, code, attempt]);
  const currentQuote = quote?.key === key ? quote : undefined;
  const amount = currentQuote?.value;

  useEffect(() => {
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      quoteBooking({ productId, startAt, endAt, quantity: quantite, code }, request.signal).then(
        (value) => {
          if (!request.signal.aborted) setQuote({ key, value });
        },
        (error) => {
          if (!request.signal.aborted) {
            setQuote({ key, error: error instanceof Error ? error.message : "Tarif indisponible." });
          }
        },
      );
    }, code ? 350 : 0);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [productId, startAt, endAt, quantite, code, key]);

  async function envoyer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!amount || envoiEnCours) return;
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
        code,
        expectedTotal: amount.total,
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
          total {prix.format(reservation.totalPrice)} TVA comprise
        </p>
        <Link to={`${publicPaths.compte}/reservations/${reservation.reservationId}`}>Détail et consignes de retrait</Link>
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
          Code promotionnel (facultatif)
          <input
            type="text"
            autoComplete="off"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setErreur("");
            }}
          />
        </label>
        <div className="reservation-form__quote" aria-live="polite">
          {!currentQuote && <p>Calcul du montant…</p>}
          {currentQuote?.error && <p role="alert">{currentQuote.error}</p>}
          {amount && (
            <>
              <p>{quantite} × {prix.format(amount.unitPrice)} × {amount.rentalDays} jour{amount.rentalDays > 1 ? "s" : ""} = {prix.format(amount.subtotal)}</p>
              {amount.discount > 0 && <p>Remise de {prix.format(amount.discount)}</p>}
              <strong>Total de la location {prix.format(amount.total)}</strong>
              {/* PRIX03 : prix aux particuliers affichés TVA comprise ; la base n'ajoute aucune taxe. */}
              <p className="reservation-form__hint">Montants TVA comprise.</p>
            </>
          )}
          {(currentQuote?.error || erreur) && (
            <button type="button" onClick={() => {
              setAttempt((previous) => previous + 1);
              setErreur("");
            }}>Actualiser le montant</button>
          )}
        </div>
        <p className="reservation-form__deposit">
          La caution annuelle de 300 € est distincte du prix de location.
          Elle peut couvrir la perte ou la détérioration du matériel.
        </p>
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
        <button type="submit" disabled={!amount} className="reservation-form__submit">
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
