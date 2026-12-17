import { useEffect, useState } from "react";
import "./ReservationActions.css";

export interface ExtensionRequestPayload {
  newReturnDate: string; // format YYYY-MM-DD
  extraDays: number;
  estimatedExtraCost: number;
  reason?: string;
}

interface ExtendReservationModalProps {
  isOpen: boolean;
  reference: string;
  currentReturnDate: string; // format YYYY-MM-DD
  dailyRateTotal: number; // somme des prix/jour (ou prix/jour × quantité)
  onClose: () => void;
  onSubmitExtension: (payload: ExtensionRequestPayload) => Promise<void> | void;
}

const euro = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

const dateFormat = new Intl.DateTimeFormat("fr-BE", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function addDaysToIsoDate(isoDate: string, daysToAdd: number): string {
  const base = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setDate(base.getDate() + daysToAdd);
  return base.toISOString().slice(0, 10);
}

function diffDays(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T12:00:00`).getTime();
  const end = new Date(`${endIso}T12:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((end - start) / msPerDay);
}

export function ExtendReservationModal({
  isOpen,
  reference,
  currentReturnDate,
  dailyRateTotal,
  onClose,
  onSubmitExtension,
}: ExtendReservationModalProps) {
  const minNewReturnDate = addDaysToIsoDate(currentReturnDate, 1);

  const [newReturnDate, setNewReturnDate] = useState(minNewReturnDate);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNewReturnDate(addDaysToIsoDate(currentReturnDate, 1));
    setReason("");
    setError(null);
  }, [currentReturnDate, isOpen]);

  if (!isOpen) return null;

  const extraDays = diffDays(currentReturnDate, newReturnDate);
  const estimatedExtraCost = extraDays > 0 ? extraDays * dailyRateTotal : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!newReturnDate) {
      setError("Veuillez choisir une nouvelle date de retour.");
      return;
    }

    if (extraDays <= 0) {
      setError(
        "La nouvelle date de retour doit être postérieure à la date de retour actuelle.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitExtension({
        newReturnDate,
        extraDays,
        estimatedExtraCost,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible d'envoyer la demande de prolongation pour le moment.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="extend-modal-title"
    >
      <div className="modal-card">
        <h3 id="extend-modal-title">Demander une prolongation — {reference}</h3>
        <p>
          Retour actuel prévu le{" "}
          <strong>
            {dateFormat.format(new Date(`${currentReturnDate}T12:00:00`))}
          </strong>
          . La prolongation reste soumise à disponibilité et validation.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="extend-return-date">
            Nouvelle date de retour souhaitée
          </label>
          <input
            id="extend-return-date"
            type="date"
            value={newReturnDate}
            min={minNewReturnDate}
            onChange={(e) => setNewReturnDate(e.target.value)}
            disabled={isSubmitting}
          />

          {extraDays > 0 && (
            <p className="reservation-actions__note">
              Prolongation estimée :{" "}
              <strong>
                +{extraDays} jour{extraDays > 1 ? "s" : ""}
              </strong>{" "}
              soit <strong>{euro.format(estimatedExtraCost)}</strong> (tarif
              journalier actuel : {euro.format(dailyRateTotal)}/j).
            </p>
          )}

          <label htmlFor="extend-reason">Commentaire (optionnel)</label>
          <textarea
            id="extend-reason"
            rows={3}
            placeholder="Précisez si besoin le motif de votre demande..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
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
              disabled={isSubmitting || extraDays <= 0}
            >
              {isSubmitting ? "Envoi..." : "Envoyer la demande"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}