import { useState } from "react";
import { brusselsInstant, toBrusselsInput } from "../../catalogue/rentalPeriod";
import "./ReservationActions.css";

export interface ExtensionRequestPayload {
  /** Instant ISO du nouveau retour (saisi en heure de Bruxelles). */
  newReturnDate: string;
  extraDays: number;
  estimatedExtraCost: number;
}

interface ExtendReservationModalProps {
  isOpen: boolean;
  reference: string;
  /** Retour actuel au format datetime-local de Bruxelles (AAAA-MM-JJTHH:mm). */
  currentReturnDate: string;
  /** Début de location : la base compte les jours depuis le retrait. */
  initialPickupAt: Date;
  dailyRateTotal: number;
  onClose: () => void;
  onSubmitExtension: (payload: ExtensionRequestPayload) => Promise<void> | void;
}

const DAY = 86_400_000;
const MAX_EXTENSION_DAYS = 30;

const euro = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

const dateFormat = new Intl.DateTimeFormat("fr-BE", {
  timeZone: "Europe/Brussels",
  dateStyle: "medium",
  timeStyle: "short",
});

function shiftInput(value: string, days: number) {
  const instant = brusselsInstant(value);
  return instant ? toBrusselsInput(new Date(Date.parse(instant) + days * DAY)) : value;
}

export function ExtendReservationModal({
  isOpen,
  reference,
  currentReturnDate,
  initialPickupAt,
  dailyRateTotal,
  onClose,
  onSubmitExtension,
}: ExtendReservationModalProps) {
  // Le parent monte la modale à chaque ouverture : l’état initial suffit, sans effet de réinitialisation.
  const [newReturnDate, setNewReturnDate] = useState(() => shiftInput(currentReturnDate, 1));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentReturnAt = brusselsInstant(currentReturnDate);
  const requestedReturnAt = brusselsInstant(newReturnDate);
  // Même calcul que babygo_security.calculate_extension : jours entamés depuis le retrait.
  const daysUntil = (iso: string) => Math.ceil((Date.parse(iso) - initialPickupAt.getTime()) / DAY);
  const extraDays = currentReturnAt && requestedReturnAt && requestedReturnAt > currentReturnAt
    ? daysUntil(requestedReturnAt) - daysUntil(currentReturnAt)
    : 0;
  const tooLong = Boolean(currentReturnAt && requestedReturnAt
    && Date.parse(requestedReturnAt) - Date.parse(currentReturnAt) > MAX_EXTENSION_DAYS * DAY);
  const estimatedExtraCost = Math.max(0, extraDays) * dailyRateTotal;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!requestedReturnAt || !currentReturnAt) {
      setError("Choisissez une date et une heure valides en Belgique.");
      return;
    }
    if (requestedReturnAt <= currentReturnAt) {
      setError("La nouvelle date de retour doit être postérieure au retour actuel.");
      return;
    }
    if (tooLong) {
      setError(`La prolongation est limitée à ${MAX_EXTENSION_DAYS} jours.`);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitExtension({ newReturnDate: requestedReturnAt, extraDays, estimatedExtraCost });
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
        {currentReturnAt && (
          <p>
            Retour actuel prévu le <strong>{dateFormat.format(new Date(currentReturnAt))}</strong>.
            La prolongation reste soumise à la disponibilité du matériel et à la validation de l’agence.
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="extend-return-date">
            Nouvelle date de retour souhaitée (heure de Bruxelles)
          </label>
          <input
            id="extend-return-date"
            type="datetime-local"
            value={newReturnDate}
            min={currentReturnDate}
            onChange={(e) => setNewReturnDate(e.target.value)}
            disabled={isSubmitting}
          />

          {extraDays > 0 && !tooLong && (
            <p className="reservation-actions__note">
              Prolongation estimée :{" "}
              <strong>
                +{extraDays} jour{extraDays > 1 ? "s" : ""}
              </strong>{" "}
              soit <strong>{euro.format(estimatedExtraCost)}</strong> (tarif
              journalier actuel : {euro.format(dailyRateTotal)}/j). Le montant définitif est calculé par l’agence.
            </p>
          )}
          {tooLong && (
            <p className="form-error" role="alert">La prolongation est limitée à {MAX_EXTENSION_DAYS} jours.</p>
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
              disabled={isSubmitting || extraDays <= 0 || tooLong}
            >
              {isSubmitting ? "Envoi..." : "Envoyer la demande"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
