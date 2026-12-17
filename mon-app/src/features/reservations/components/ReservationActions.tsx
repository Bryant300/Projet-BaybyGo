import "./ReservationActions.css";

interface ReservationActionsProps {
  status: "confirmed" | "cancelled" | "modified";
  onEdit: () => void;
  onCancel: () => void;
  onExtend?: () => void;
  hasPendingExtension?: boolean;
  onChangeArticle?: () => void;
  canChangeArticle?: boolean;
}

export function ReservationActions({
  status,
  onEdit,
  onCancel,
  onExtend,
  hasPendingExtension = false,
  onChangeArticle,
  canChangeArticle = true,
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

          {onChangeArticle && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onChangeArticle}
              disabled={!canChangeArticle}
              title={
                !canChangeArticle
                  ? "Le changement d'article n'est plus possible (délai de 24/48h dépassé)."
                  : undefined
              }
            >
              Changer un article
            </button>
          )}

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
