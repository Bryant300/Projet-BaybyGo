import { useEffect, useState } from "react";
import "./ReservationActions.css";
export interface UpdatedDatesPayload {
  pickupDate: string; // format YYYY-MM-DD
  returnDate: string; // format YYYY-MM-DD
}

interface EditReservationDatesModalProps {
  isOpen: boolean;
  reference: string;
  initialPickupDate: string;
  initialReturnDate: string;
  onClose: () => void;
  onSave: (dates: UpdatedDatesPayload) => Promise<void> | void;
}

export function EditReservationDatesModal({
  isOpen,
  reference,
  initialPickupDate,
  initialReturnDate,
  onClose,
  onSave,
}: EditReservationDatesModalProps) {
  const [pickupDate, setPickupDate] = useState(initialPickupDate);
  const [returnDate, setReturnDate] = useState(initialReturnDate);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPickupDate(initialPickupDate);
    setReturnDate(initialReturnDate);
    setError(null);
  }, [initialPickupDate, initialReturnDate, isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!pickupDate || !returnDate) {
      setError(
        "Veuillez renseigner une date de retrait et une date de retour.",
      );
      return;
    }

    if (returnDate < pickupDate) {
      setError(
        "La date de retour doit être postérieure ou égale à la date de retrait.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({ pickupDate, returnDate });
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
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h3>Modifier les dates — {reference}</h3>
        <form onSubmit={handleSubmit}>
          <label htmlFor="edit-pickup-date">Nouvelle date de retrait</label>
          <input
            id="edit-pickup-date"
            type="date"
            value={pickupDate}
            onChange={(e) => setPickupDate(e.target.value)}
            disabled={isSubmitting}
          />

          <label htmlFor="edit-return-date">Nouvelle date de retour</label>
          <input
            id="edit-return-date"
            type="date"
            value={returnDate}
            min={pickupDate || undefined}
            onChange={(e) => setReturnDate(e.target.value)}
            disabled={isSubmitting}
          />

          {error && <p className="form-error">{error}</p>}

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
