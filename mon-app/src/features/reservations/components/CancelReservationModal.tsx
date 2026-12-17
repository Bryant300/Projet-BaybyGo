import { useState } from "react";
import "./ReservationActions.css";
interface CancelReservationModalProps {
  isOpen: boolean;
  reference: string;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
}

export function CancelReservationModal({
  isOpen,
  reference,
  onClose,
  onConfirm,
}: CancelReservationModalProps) {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleConfirm() {
    setError(null);
    setIsSubmitting(true);
    try {
      await onConfirm(reason);
      setReason("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible d'annuler la réservation pour le moment.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h3>Annuler la réservation {reference}</h3>
        <p>
          Êtes-vous sûr de vouloir annuler cette réservation ? Cette action est
          définitive.
        </p>

        <label htmlFor="cancel-reason">
          Motif d&apos;annulation (optionnel)
        </label>
        <textarea
          id="cancel-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ex. : changement de dates de voyage..."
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
            Garder ma réservation
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={handleConfirm}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Annulation..." : "Confirmer l'annulation"}
          </button>
        </div>
      </div>
    </div>
  );
}
