import "./ReservationActions.css";

interface ReservationActionsProps {
  onEdit?: () => void;
  onCancel?: () => void;
  onExtend?: () => void;
  hasPendingExtension?: boolean;
  onChangeArticle?: () => void;
  canChangeArticle?: boolean;
}

export function ReservationActions({
  onEdit,
  onCancel,
  onExtend,
  hasPendingExtension = false,
  onChangeArticle,
  canChangeArticle = true,
}: ReservationActionsProps) {
  return (
    <div className="reservation-actions">
          {onEdit && (
          <button type="button" className="btn-primary" onClick={onEdit}>
            Modifier les dates
          </button>
          )}

          {onChangeArticle && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onChangeArticle}
              disabled={!canChangeArticle}
              title={
                !canChangeArticle
                  ? "Le changement d'article n'est plus possible à moins de 48 h du retrait."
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

          {onCancel && <button
            type="button"
            className="btn-danger-outline"
            onClick={onCancel}
          >
            Annuler la réservation
          </button>}
    </div>
  );
}
