import "./ReservationActions.css";

interface ReservationActionsProps {
  status: "confirmed" | "cancelled" | "modified";
  onEdit: () => void;
  onCancel: () => void;
  onExtend?: () => void;
  hasPendingExtension?: boolean;
}

export function ReservationActions({
  status,
  onEdit,
  onCancel,
  onExtend,
  hasPendingExtension = false,
}: ReservationActionsProps) {
  const isCancelled = status === "cancelled";

  return (
    <div className="reservation-actions">
      {isCancelled ? (
        <p className="reservation-actions__note">
          Cette réservation est annulée. Les modifications et demandes de
          prolongation ne sont plus disponibles.
        </p>
      ) : (
        <>
          <button type="button" className="btn-primary" onClick={onEdit}>
            Modifier les dates
          </button>

          {onExtend && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onExtend}
              disabled={hasPendingExtension}
            >
              {hasPendingExtension
                ? "Demande de prolongation envoyée"
                : "Demander une prolongation"}
            </button>
          )}

          <button
            type="button"
            className="btn-danger-outline"
            onClick={onCancel}
          >
            Annuler la réservation
          </button>
        </>
      )}
    </div>
  );
}
