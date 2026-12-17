import { useState } from "react";
import { readRentalPeriod } from "../../catalogue/rentalPeriod";
import "./ReservationActions.css";

/** Instants ISO calculés depuis l'heure de Bruxelles saisie par la famille. */
export interface UpdatedDatesPayload {
  pickupDate: string;
  returnDate: string;
}

const euro = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });

interface EditReservationDatesModalProps {
  isOpen: boolean;
  reference: string;
  initialPickupDate: string;
  initialReturnDate: string;
  /** Somme des tarifs journaliers des articles, pour l'estimation affichée. */
  dailyRateTotal: number;
  onClose: () => void;
  onSave: (dates: UpdatedDatesPayload) => Promise<void> | void;
}

export function EditReservationDatesModal({
  isOpen,
  reference,
  initialPickupDate,
  initialReturnDate,
  dailyRateTotal,
  onClose,
  onSave,
}: EditReservationDatesModalProps) {
  // Le parent monte la modale à chaque ouverture : l’état initial suffit, sans effet de réinitialisation.
  const [pickupDate, setPickupDate] = useState(initialPickupDate);
  const [returnDate, setReturnDate] = useState(initialReturnDate);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const period = readRentalPeriod(pickupDate, returnDate);
  const estimatedDays = period.status === "valid"
    ? Math.ceil((Date.parse(period.endAt) - Date.parse(period.startAt)) / 86_400_000)
    : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (period.status !== "valid") {
      setError(
        period.status === "none"
          ? "Veuillez renseigner une date de retrait et une date de retour."
          : period.message,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({ pickupDate: period.startAt, returnDate: period.endAt });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de modifier les dates pour le moment.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-dates-title">
      <div className="modal-card">
        <h3 id="edit-dates-title">Modifier les dates — {reference}</h3>
        <p>Heures de Bruxelles. La disponibilité est revérifiée par l’agence au moment de l’enregistrement.</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="edit-pickup-date">Nouvelle date de retrait</label>
          <input
            id="edit-pickup-date"
            type="datetime-local"
            value={pickupDate}
            onChange={(e) => setPickupDate(e.target.value)}
            disabled={isSubmitting}
          />

          <label htmlFor="edit-return-date">Nouvelle date de retour</label>
          <input
            id="edit-return-date"
            type="datetime-local"
            value={returnDate}
            min={pickupDate || undefined}
            onChange={(e) => setReturnDate(e.target.value)}
            disabled={isSubmitting}
          />

          {estimatedDays > 0 && (
            <p className="reservation-actions__note">
              Nouvelle durée : <strong>{estimatedDays} jour{estimatedDays > 1 ? "s" : ""}</strong>, soit environ{" "}
              <strong>{euro.format(estimatedDays * dailyRateTotal)}</strong> hors caution. Le montant final est calculé par le serveur.
            </p>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Enregistrement..." : "Enregistrer les dates"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
