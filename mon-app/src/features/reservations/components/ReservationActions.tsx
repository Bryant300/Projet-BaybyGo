import type { ReservationStatus } from "../services/reservationService";
import "./ReservationActions.css";
interface ReservationActionsProps {
  status: ReservationStatus;
  onEdit: () => void;
  onCancel: () => void;
}

const STATUS_LABELS: Record<ReservationStatus, string> = {
  confirmed: "Confirmée",
  modified: "Modifiée",
  cancelled: "Annulée",
};

export function ReservationStatusBadge({
  status,
}: {
  status: ReservationStatus;
}) {
  return (
    <span className={`status-badge status-badge--${status}`}>
      ● {STATUS_LABELS[status]}
    </span>
  );
}

export function ReservationActions({
  status,
  onEdit,
  onCancel,
}: ReservationActionsProps) {
  const isCancelled = status === "cancelled";

  return (
    <div className="reservation-actions">
      <button
        type="button"
        className="btn-primary"
        onClick={onEdit}
        disabled={isCancelled}
      >
        Modifier les dates
      </button>

      <button
        type="button"
        className="btn-danger-outline"
        onClick={onCancel}
        disabled={isCancelled}
      >
        Annuler la réservation
      </button>

      {isCancelled && (
        <p className="reservation-actions__note">
          Cette réservation a été annulée et ne peut plus être modifiée.
        </p>
      )}
    </div>
  );
}
