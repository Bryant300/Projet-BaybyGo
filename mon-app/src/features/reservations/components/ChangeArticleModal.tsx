import { useEffect, useMemo, useState } from "react";
import "./ReservationActions.css";

export interface ChangeableArticleOption {
  productId: string;
  productSlug: string;
  productName: string;
  unitPricePerDay: number;
}

export interface ChangeArticlePayload {
  oldProductSlug: string;
  oldProductName: string;
  newProductId: string;
  newProductSlug: string;
  newProductName: string;
  newUnitPricePerDay: number;
  priceDifference: number; // positif = supplément, négatif = réduction
  reason?: string;
}

interface ChangeArticleModalProps {
  isOpen: boolean;
  reference: string;
  pickupAt: Date;
  rentalDays: number;
  minHoursBeforePickup?: number; // 24 ou 48 (48h par défaut)
  currentArticles: Array<{
    productSlug: string;
    productName: string;
    unitPricePerDay: number;
  }>;
  availableReplacements: ChangeableArticleOption[];
  onClose: () => void;
  onSubmitChange: (payload: ChangeArticlePayload) => Promise<void> | void;
}

const euro = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

export function ChangeArticleModal({
  isOpen,
  reference,
  pickupAt,
  rentalDays,
  minHoursBeforePickup = 48,
  currentArticles,
  availableReplacements,
  onClose,
  onSubmitChange,
}: ChangeArticleModalProps) {
  const [selectedOldSlug, setSelectedOldSlug] = useState(
    currentArticles[0]?.productSlug ?? "",
  );
  const [selectedNewId, setSelectedNewId] = useState("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hoursUntilPickup = useMemo(() => {
    const diffMs = pickupAt.getTime() - Date.now();
    return diffMs / (1000 * 60 * 60);
  }, [pickupAt]);

  const isWithinAllowedWindow = hoursUntilPickup >= minHoursBeforePickup;

  const filteredReplacements = useMemo(
    () =>
      availableReplacements.filter(
        (item) => item.productSlug !== selectedOldSlug,
      ),
    [availableReplacements, selectedOldSlug],
  );

  useEffect(() => {
    if (!isOpen) return;
    const firstOld = currentArticles[0]?.productSlug ?? "";
    setSelectedOldSlug(firstOld);
    const firstReplacement = availableReplacements.find(
      (item) => item.productSlug !== firstOld,
    );
    setSelectedNewId(firstReplacement?.productId ?? "");
    setReason("");
    setError(null);
  }, [isOpen, currentArticles, availableReplacements]);

  useEffect(() => {
    if (!filteredReplacements.some((item) => item.productId === selectedNewId)) {
      setSelectedNewId(filteredReplacements[0]?.productId ?? "");
    }
  }, [filteredReplacements, selectedNewId]);

  if (!isOpen) return null;

  const selectedOldArticle = currentArticles.find(
    (item) => item.productSlug === selectedOldSlug,
  );
  const selectedNewArticle = filteredReplacements.find(
    (item) => item.productId === selectedNewId,
  );

  const priceDifference =
    selectedOldArticle && selectedNewArticle
      ? (selectedNewArticle.unitPricePerDay -
          selectedOldArticle.unitPricePerDay) *
        rentalDays
      : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isWithinAllowedWindow) {
      setError(
        `Le changement d'article n'est plus possible à moins de ${minHoursBeforePickup}h du retrait.`,
      );
      return;
    }

    if (!selectedOldArticle) {
      setError("Veuillez sélectionner l'article à remplacer.");
      return;
    }

    if (!selectedNewArticle) {
      setError("Veuillez sélectionner un article de remplacement.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitChange({
        oldProductSlug: selectedOldArticle.productSlug,
        oldProductName: selectedOldArticle.productName,
        newProductId: selectedNewArticle.productId,
        newProductSlug: selectedNewArticle.productSlug,
        newProductName: selectedNewArticle.productName,
        newUnitPricePerDay: selectedNewArticle.unitPricePerDay,
        priceDifference,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible d'envoyer la demande de changement d'article pour le moment.",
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
      aria-labelledby="change-article-modal-title"
    >
      <div className="modal-card">
        <h3 id="change-article-modal-title">
          Changer un article — {reference}
        </h3>
        <p>
          Le changement d&apos;article est possible jusqu&apos;à{" "}
          <strong>{minHoursBeforePickup}h avant le retrait</strong>, sous
          réserve de disponibilité en stock.
        </p>

        {!isWithinAllowedWindow && (
          <p className="form-error">
            Délai dépassé : votre retrait a lieu dans moins de{" "}
            {minHoursBeforePickup}h. Veuillez contacter la boutique pour toute
            modification.
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="change-old-article">Article à remplacer</label>
          <select
            id="change-old-article"
            value={selectedOldSlug}
            onChange={(e) => setSelectedOldSlug(e.target.value)}
            disabled={isSubmitting || !isWithinAllowedWindow}
          >
            {currentArticles.map((article) => (
              <option key={article.productSlug} value={article.productSlug}>
                {article.productName} ({euro.format(article.unitPricePerDay)}/j)
              </option>
            ))}
          </select>

          <label htmlFor="change-new-article">
            Nouvel article de remplacement
          </label>
          <select
            id="change-new-article"
            value={selectedNewId}
            onChange={(e) => setSelectedNewId(e.target.value)}
            disabled={
              isSubmitting ||
              !isWithinAllowedWindow ||
              filteredReplacements.length === 0
            }
          >
            {filteredReplacements.length === 0 ? (
              <option value="">Aucun article de remplacement disponible</option>
            ) : (
              filteredReplacements.map((article) => (
                <option key={article.productId} value={article.productId}>
                  {article.productName} ({euro.format(article.unitPricePerDay)}
                  /j)
                </option>
              ))
            )}
          </select>

          {selectedOldArticle && selectedNewArticle && (
            <p className="reservation-actions__note">
              Différence estimée sur {rentalDays} jour
              {rentalDays > 1 ? "s" : ""} :{" "}
              <strong>
                {priceDifference > 0 ? "+" : ""}
                {euro.format(priceDifference)}
              </strong>{" "}
              {priceDifference > 0
                ? "(supplément à prévoir)"
                : priceDifference < 0
                  ? "(réduction / avoir)"
                  : "(même tarif)"}
              .
            </p>
          )}

          <label htmlFor="change-article-reason">
            Commentaire (optionnel)
          </label>
          <textarea
            id="change-article-reason"
            rows={3}
            placeholder="Précisez si besoin la raison du changement..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={isSubmitting || !isWithinAllowedWindow}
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
              disabled={
                isSubmitting ||
                !isWithinAllowedWindow ||
                !selectedOldArticle ||
                !selectedNewArticle
              }
            >
              {isSubmitting ? "Envoi..." : "Confirmer le changement"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}