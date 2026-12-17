// CLIENT — Page « Détail de la réservation » (maquette Figma « Reservation details »).
// Ouverte par le bouton « Voir le détail » de la page Mon compte : /compte/reservations/:id
//
// Contenu :
//   1. retour à « Mes réservations », référence et statut ;
//   2. carte « Dates & Point de retrait » ;
//   3. carte « Équipement loué » (photo, nom, prix/jour × jours) ;
//   4. « Récapitulatif » (sous-total, retrait gratuit, total, caution) ;
//   5. actions RESA05 / RESA06 (modifier les dates, demander une prolongation / annuler la réservation).
// Les données viennent de la fonction serveur get_my_reservation(id), qui vérifie que la réservation
// appartient bien au compte connecté.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { publicPaths } from "../../components/layout/publicNavigation";
import { useAuth } from "../auth/useAuth";
import {
  getMyReservation,
  groupArticles,
  statusLabels,
  type ReservationDetail,
} from "./services/clientService";
import { ChangeArticleModal, type ChangeableArticleOption } from "../reservations/components/ChangeArticleModal";
import { EditReservationDatesModal } from "../reservations/components/EditReservationDatesModal";
import { ReservationActions } from "../reservations/components/ReservationActions";
import { ExtendReservationModal } from "../reservations/components/ExtendReservationModal";
import { cancelBooking, changeArticle, editBooking, loadReplacements, requestExtension } from "../reservations/services/reservationService";
import { toBrusselsInput } from "../catalogue/rentalPeriod";
import BonsLocation from "../admin/components/BonsLocation";
import { CancelReservationModal } from "../reservations/components/CancelReservationModal";
import "./MesReservationsPage.css";
import "./ReservationDetailPage.css";

// Informations fixes de l'atelier (les mêmes que dans le pied de page).
const ATELIER = {
  adresse: "Boutique & Atelier Ixelles, Rue du Page 42, 1050 Bruxelles",
  horaires: "10h00 – 18h30",
};
const CHANGE_ARTICLE_MIN_HOURS = 48;
const dateFormat = new Intl.DateTimeFormat("fr-BE", {
  timeZone: "Europe/Brussels",
  dateStyle: "medium",
  timeStyle: "short",
});
const euro = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

/** Nom lisible du moyen de paiement enregistré par le serveur (« bancontact » → « Bancontact »). */
function paymentLabel(provider: string): string {
  const labels: Record<string, string> = {
    bancontact: "Bancontact",
    card: "Carte bancaire",
    stripe: "Carte bancaire",
  };
  return (
    labels[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1)
  );
}

/** Texte de la caution selon son état (une caution annulée n'est pas affichée). */
const depositTexts: Record<
  "pending" | "held" | "settled" | "cancelled",
  string
> = {
  pending: "à déposer lors du retrait",
  held: "empreinte bancaire non débitée",
  settled: "caution clôturée",
  cancelled: "caution annulée",
};

/** Ce qui est chargé pour une réservation. */
interface LoadResult {
  key: string;
  detail: ReservationDetail | null;
  error: string;
}

// Petites icônes de la maquette (décoratives).
const CalendarIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18M9 15l2 2 4-4" />
  </svg>
);
const PinIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);
const BoxIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
    <path d="M3 8l9 5 9-5M12 13v8" />
  </svg>
);
const LockIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

export default function ReservationDetailPage() {
  const { id = "" } = useParams();
  const { session, loading: sessionLoading } = useAuth();
  const userId = session?.user.id;

  const [result, setResult] = useState<LoadResult | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [isChangeArticleModalOpen, setIsChangeArticleModalOpen] = useState(false);
  const [replacements, setReplacements] = useState<ChangeableArticleOption[]>([]);
  const [replacementError, setReplacementError] = useState("");
  const [loadingReplacements, setLoadingReplacements] = useState(false);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");
  // Heure de référence des délais, renouvelée à chaque rechargement de la réservation.
  const [now, setNow] = useState(() => Date.now());

  function refresh(message: string) {
    setNotice(message);
    setResult(null);
    setReload(previous => previous + 1);
    setNow(Date.now());
  }


  // Chargement de la réservation dès que l'on sait qui est connecté.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const key = `${userId}:${id}`;

    getMyReservation(id)
      .then((detail) => {
        if (!cancelled) setResult({ key, detail, error: "" });
      })
      .catch((loadError) => {
        if (cancelled) return;
        setResult({
          key,
          detail: null,
          error:
            loadError instanceof Error
              ? loadError.message
              : "Une erreur est survenue.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [userId, id, reload]);

  const backLink = (
    <Link className="detail-page__back" to={publicPaths.compte}>
      ← Retour à mes réservations
    </Link>
  );

  // Visiteur non connecté
  if (!sessionLoading && !session) {
    return (
      <div className="client-page">
        {backLink}
        <p className="client-page__empty">
          Connectez-vous pour voir le détail de vos réservations.
        </p>
      </div>
    );
  }

  const current = result && result.key === `${userId}:${id}` ? result : null;

  // Chargement
  if (sessionLoading || !current) {
    return (
      <div className="client-page">
        <p className="client-page__state" role="status">
          Chargement de la réservation…
        </p>
      </div>
    );
  }

  // Erreur technique
  if (current.error) {
    return (
      <div className="client-page">
        {backLink}
        <p className="client-page__error" role="alert">
          {current.error}
        </p>
      </div>
    );
  }

  // Introuvable (ou réservation d'une autre famille : même message, pour ne rien révéler)
  const reservation = current.detail;
  if (!reservation) {
    return (
      <div className="client-page">
        {backLink}
        <p className="client-page__empty">Cette réservation est introuvable.</p>
      </div>
    );
  }

  const activeExtension = reservation.pendingExtension;
  const dailyRateTotal = reservation.articles.reduce(
    (sum, article) => sum + article.unitPricePerDay,
    0,
  );
  const days = reservation.articles[0]?.rentalDays;
  const hoursUntilPickup = (reservation.pickupAt.getTime() - now) / 3_600_000;
  const beforePickup = hoursUntilPickup > 0 && ["confirmed", "pending"].includes(reservation.status);
  const canExtend = reservation.returnAt.getTime() > now && ["confirmed", "in_progress"].includes(reservation.status);
  const specialPrice = reservation.discountAmount > 0 || reservation.taxAmount > 0;
  const canEdit = beforePickup && !activeExtension && !specialPrice;

  async function showReplacements(booking: ReservationDetail) {
    setLoadingReplacements(true);
    setReplacementError("");
    try {
      const options = await loadReplacements(booking.pickupAt, booking.returnAt, new AbortController().signal);
      setReplacements(options);
      setIsChangeArticleModalOpen(true);
    } catch {
      setReplacementError("Impossible de vérifier le stock de remplacement. Veuillez réessayer.");
    } finally {
      setLoadingReplacements(false);
    }
  }


  // Nombre total d'exemplaires, et lignes regroupées (exemplaires identiques = une ligne « × 2 »).
  const articleCount = reservation.articles.length;
  const groupedArticles = groupArticles(reservation.articles);
  const isPaid =
    reservation.payment?.status === "paid" ||
    reservation.payment?.status === "partially_refunded";
  const deposit =
    reservation.deposit && reservation.deposit.status !== "cancelled"
      ? reservation.deposit
      : null;

  return (
    <div className="client-page detail-page">
      {/* 1. En-tête */}
      {backLink}
      <p className="detail-page__eyebrow">Détail de location</p>
      <h1 className="detail-page__title">
        Réservation #{reservation.reference}
      </h1>
      <span className={`client-status client-status--${reservation.status}`}>
        {statusLabels[reservation.status]}
      </span>
      {notice && <p role="status">{notice}</p>}

      <div className="detail-page__layout">
        <div className="detail-page__main">
          {/* 2. Dates & Point de retrait */}
          <section className="detail-card" aria-labelledby="detail-dates">
            <h2 className="detail-card__title" id="detail-dates">
              <span className="detail-card__icon">
                <CalendarIcon />
              </span>
              Dates &amp; Point de retrait
            </h2>
            <div className="detail-card__grid">
              <div className="detail-box">
                <p className="detail-box__label">Date de retrait</p>
                <p className="detail-box__value">
                  {dateFormat.format(reservation.pickupAt)}
                </p>
              </div>
              <div className="detail-box">
                <p className="detail-box__label">Date de retour</p>
                <p className="detail-box__value">
                  {dateFormat.format(reservation.returnAt)}
                </p>
              </div>
            </div>
            <div className="detail-box detail-box--icon">
              <PinIcon />
              <div>
                <p className="detail-box__label">Point de retrait</p>
                <p className="detail-box__value">{ATELIER.adresse}</p>
              </div>
            </div>
            {(beforePickup || reservation.status === "in_progress") && (
              <div className="detail-box">
                <p className="detail-box__label">Retrait et retour</p>
                <p className="detail-box__value detail-box__value--small">
                  Présentez votre référence en agence lors du retrait. Rapportez l’équipement et ses accessoires à la même adresse à l’heure prévue.
                  Horaires de l’atelier {ATELIER.horaires}, heure belge.
                </p>
              </div>
            )}
            {activeExtension && (
              <div className="detail-box" role="status">
                <p className="detail-box__label">Prolongation en attente de validation</p>
                <p className="detail-box__value detail-box__value--small">
                  Retour demandé le <strong>{dateFormat.format(activeExtension.newReturnAt)}</strong>.
                  Supplément de {euro.format(activeExtension.additionalAmount)} pour {activeExtension.additionalDays} jour(s).
                </p>
              </div>
            )}
          </section>

          {/* 3. Équipement loué */}
          <section className="detail-card" aria-labelledby="detail-articles">
            <div className="detail-card__head">
              <h2 className="detail-card__title" id="detail-articles">
                <span className="detail-card__icon">
                  <BoxIcon />
                </span>
                Équipement loué
              </h2>
              <span className="detail-card__count">
                {articleCount} article{articleCount > 1 ? "s" : ""}
              </span>
            </div>
            <ul className="detail-articles">
              {groupedArticles.map(({ article, quantity }, index) => {
                const lineDays = article.rentalDays;
                const lineTotal = article.totalPrice * quantity;

                return (
                  <li
                    className="detail-article"
                    key={`${article.productSlug}-${index}`}
                  >
                    {article.imageUrl ? (
                      <img
                        className="detail-article__photo"
                        src={article.imageUrl}
                        alt={article.imageAlt ?? ""}
                      />
                    ) : (
                      <span
                        className="detail-article__photo detail-article__photo--empty"
                        aria-hidden="true"
                      />
                    )}
                    <div className="detail-article__info">
                      <p className="detail-article__name-line">
                        <Link
                          className="detail-article__name"
                          to={`${publicPaths.catalogue}/${article.productSlug}`}
                        >
                          {article.productName}
                        </Link>
                        {quantity > 1 && (
                          <span className="detail-article__quantity">
                            × {quantity}
                          </span>
                        )}
                      </p>
                      <p className="detail-article__price-line">
                        {quantity > 1 && `${quantity} × `}
                        {euro.format(article.unitPricePerDay)}/jour × {lineDays}{" "}
                        jour
                        {lineDays > 1 ? "s" : ""}
                      </p>
                    </div>
                    <p className="detail-article__total">
                      {euro.format(lineTotal)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
          <BonsLocation reservationId={reservation.id} />
        </div>

        <aside className="detail-page__side">
          {/* 4. Récapitulatif */}
          <section className="detail-card" aria-labelledby="detail-recap">
            <h2 className="detail-card__title" id="detail-recap">
              Récapitulatif
            </h2>
            <dl className="detail-recap">
              <div>
                <dt>
                  Sous-total
                  {days ? ` (${days} jour${days > 1 ? "s" : ""})` : ""}
                </dt>
                <dd>{euro.format(reservation.subtotal)}</dd>
              </div>
              {reservation.taxAmount > 0 && (
                <div>
                  <dt>Taxes</dt>
                  <dd>{euro.format(reservation.taxAmount)}</dd>
                </div>
              )}
              {reservation.discountAmount > 0 && (
                <div>
                  <dt>Réduction</dt>
                  <dd>− {euro.format(reservation.discountAmount)}</dd>
                </div>
              )}
              <div>
                <dt>Retrait en agence</dt>
                <dd className="detail-recap__free">Gratuit</dd>
              </div>
              <div className="detail-recap__total">
                <dt>
                  {isPaid
                    ? `Total payé (${paymentLabel(reservation.payment?.provider ?? "")})`
                    : "Total à payer"}{reservation.taxAmount > 0 ? "" : " (TVA comprise)"}
                </dt>
                <dd>{euro.format(reservation.totalPrice)}</dd>
              </div>
            </dl>
            {deposit && (
              <div className="detail-box detail-box--icon">
                <LockIcon />
                <div>
                  <p className="detail-box__label">Caution</p>
                  <p className="detail-box__value detail-box__value--small">
                    {euro.format(deposit.amount)} (
                    {depositTexts[deposit.status]})
                  </p>
                </div>
              </div>
            )}
          </section>
        </aside>

        <div>
          <ReservationActions
            onEdit={canEdit ? () => setIsEditModalOpen(true) : undefined}
            onChangeArticle={canEdit ? () => void showReplacements(reservation) : undefined}
            canChangeArticle={!loadingReplacements && hoursUntilPickup >= CHANGE_ARTICLE_MIN_HOURS}
            onExtend={canExtend && !specialPrice ? () => setIsExtendModalOpen(true) : undefined}
            hasPendingExtension={Boolean(activeExtension)}
            onCancel={beforePickup ? () => setIsCancelModalOpen(true) : undefined}
          />
          {specialPrice && (beforePickup || canExtend) && <p>Pour modifier une location avec remise ou taxe, contactez l’agence.</p>}
          {loadingReplacements && <p role="status">Vérification du stock…</p>}
          {replacementError && <p role="alert">{replacementError}</p>}
        </div>
      </div>

      <CancelReservationModal
        isOpen={isCancelModalOpen}
        reference={`#${reservation.reference}`}
        onClose={() => setIsCancelModalOpen(false)}
        onConfirm={async (reason) => {
          await cancelBooking(id, reason);
          refresh("Réservation annulée.");
        }}
      />

      {isEditModalOpen && <EditReservationDatesModal
        isOpen
        reference={`#${reservation.reference}`}
        initialPickupDate={toBrusselsInput(reservation.pickupAt)}
        initialReturnDate={toBrusselsInput(reservation.returnAt)}
        dailyRateTotal={dailyRateTotal}
        onClose={() => setIsEditModalOpen(false)}
        onSave={async (newDates) => {
          await editBooking(id, newDates.pickupDate, newDates.returnDate);
          refresh("Dates modifiées.");
        }}
      />}

      {isExtendModalOpen && <ExtendReservationModal
        isOpen
        reference={`#${reservation.reference}`}
        currentReturnDate={toBrusselsInput(reservation.returnAt)}
        initialPickupAt={reservation.pickupAt}
        dailyRateTotal={dailyRateTotal}
        onClose={() => setIsExtendModalOpen(false)}
        onSubmitExtension={async (payload) => {
          await requestExtension(id, payload.newReturnDate);
          refresh("Demande de prolongation enregistrée.");
        }}
      />}
      {isChangeArticleModalOpen && <ChangeArticleModal
        isOpen
        reference={`#${reservation.reference}`}
        pickupAt={reservation.pickupAt}
        rentalDays={days ?? 1}
        minHoursBeforePickup={CHANGE_ARTICLE_MIN_HOURS}
        currentArticles={groupedArticles.map(({ article }) => article)}
        availableReplacements={replacements}
        onClose={() => setIsChangeArticleModalOpen(false)}
        onSubmitChange={async (payload) => {
          await changeArticle(id, payload);
          refresh("Article remplacé.");
        }}
      />}
    </div>
  );
}
