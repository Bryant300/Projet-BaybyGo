// CLIENT — Page « Détail de la réservation » (maquette Figma « Reservation details »).
// Ouverte par le bouton « Voir le détail » de la page Mon compte : /compte/reservations/:id
//
// Contenu :
//   1. retour à « Mes réservations », référence et statut ;
//   2. carte « Dates & Point de retrait » ;
//   3. carte « Équipement loué » (photo, nom, prix/jour × jours) ;
//   4. « Récapitulatif » (sous-total, retrait gratuit, total, caution) ;
//   5. « Besoin d'aide ? » (e-mail à l'atelier avec la référence).
// Les données viennent de la fonction serveur get_my_reservation(id), qui vérifie que la réservation
// appartient bien au compte connecté.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { publicPaths } from '../../components/layout/publicNavigation'
import { useAuth } from '../auth/useAuth'
import { getMyReservation, groupArticles, statusLabels, type ReservationDetail } from './services/clientService'
import './MesReservationsPage.css'
import './ReservationDetailPage.css'

// Informations fixes de l'atelier (les mêmes que dans le pied de page).
const ATELIER = {
  adresse: 'Boutique & Atelier Ixelles, Rue du Page 42, 1050 Bruxelles',
  horaires: '10h00 – 18h30',
  fermeture: '18h30',
}

// Formats belges : « 5 déc. 2026 » et « 28,00 € ».
const dateFormat = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', year: 'numeric' })
const euro = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' })

/** Nom lisible du moyen de paiement enregistré par le serveur (« bancontact » → « Bancontact »). */
function paymentLabel(provider: string): string {
  const labels: Record<string, string> = { bancontact: 'Bancontact', card: 'Carte bancaire', stripe: 'Carte bancaire' }
  return labels[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1)
}

/** Texte de la caution selon son état (une caution annulée n'est pas affichée). */
const depositTexts: Record<'pending' | 'held' | 'settled' | 'cancelled', string> = {
  pending: 'à déposer lors du retrait',
  held: 'empreinte bancaire non débitée',
  settled: 'caution clôturée',
  cancelled: 'caution annulée',
}

/** Ce qui est chargé pour une réservation. */
interface LoadResult {
  key: string
  detail: ReservationDetail | null
  error: string
}

// Petites icônes de la maquette (décoratives).
const CalendarIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M9 15l2 2 4-4" />
  </svg>
)
const PinIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" />
  </svg>
)
const BoxIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="M3 8l9 5 9-5M12 13v8" />
  </svg>
)
const LockIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)
const HelpIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01" />
  </svg>
)

export default function ReservationDetailPage() {
  const { id = '' } = useParams()
  const { session, loading: sessionLoading } = useAuth()
  const userId = session?.user.id
  const [result, setResult] = useState<LoadResult | null>(null)

  // Chargement de la réservation dès que l'on sait qui est connecté.
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const key = `${userId}:${id}`

    getMyReservation(id)
      .then((detail) => {
        if (!cancelled) setResult({ key, detail, error: '' })
      })
      .catch((loadError) => {
        if (cancelled) return
        setResult({ key, detail: null, error: loadError instanceof Error ? loadError.message : 'Une erreur est survenue.' })
      })

    return () => {
      cancelled = true
    }
  }, [userId, id])

  const backLink = (
    <Link className="detail-page__back" to={publicPaths.compte}>← Retour à mes réservations</Link>
  )

  // Visiteur non connecté
  if (!sessionLoading && !session) {
    return (
      <div className="client-page">
        {backLink}
        <p className="client-page__empty">Connectez-vous pour voir le détail de vos réservations.</p>
      </div>
    )
  }

  const current = result && result.key === `${userId}:${id}` ? result : null

  // Chargement
  if (sessionLoading || !current) {
    return <div className="client-page"><p className="client-page__state" role="status">Chargement de la réservation…</p></div>
  }

  // Erreur technique
  if (current.error) {
    return (
      <div className="client-page">
        {backLink}
        <p className="client-page__error" role="alert">{current.error}</p>
      </div>
    )
  }

  // Introuvable (ou réservation d'une autre famille : même message, pour ne rien révéler)
  const reservation = current.detail
  if (!reservation) {
    return (
      <div className="client-page">
        {backLink}
        <p className="client-page__empty">Cette réservation est introuvable.</p>
      </div>
    )
  }

  const days = reservation.articles[0]?.rentalDays
  // Nombre total d'exemplaires, et lignes regroupées (exemplaires identiques = une ligne « × 2 »).
  const articleCount = reservation.articles.length
  const groupedArticles = groupArticles(reservation.articles)
  const isPaid = reservation.payment?.status === 'paid' || reservation.payment?.status === 'partially_refunded'
  const deposit = reservation.deposit && reservation.deposit.status !== 'cancelled' ? reservation.deposit : null

  return (
    <div className="client-page detail-page">
      {/* 1. En-tête */}
      {backLink}
      <p className="detail-page__eyebrow">Détail de location</p>
      <h1 className="detail-page__title">Réservation #{reservation.reference}</h1>
      <span className={`client-status client-status--${reservation.status}`}>{statusLabels[reservation.status]}</span>

      <div className="detail-page__layout">
        <div className="detail-page__main">
          {/* 2. Dates & Point de retrait */}
          <section className="detail-card" aria-labelledby="detail-dates">
            <h2 className="detail-card__title" id="detail-dates">
              <span className="detail-card__icon"><CalendarIcon /></span>
              Dates &amp; Point de retrait
            </h2>
            <div className="detail-card__grid">
              <div className="detail-box">
                <p className="detail-box__label">Date de retrait</p>
                <p className="detail-box__value">{dateFormat.format(reservation.pickupAt)} ({ATELIER.horaires})</p>
              </div>
              <div className="detail-box">
                <p className="detail-box__label">Date de retour</p>
                <p className="detail-box__value">{dateFormat.format(reservation.returnAt)} (avant {ATELIER.fermeture})</p>
              </div>
            </div>
            <div className="detail-box detail-box--icon">
              <PinIcon />
              <div>
                <p className="detail-box__label">Point de retrait</p>
                <p className="detail-box__value">{ATELIER.adresse}</p>
              </div>
            </div>
          </section>

          {/* 3. Équipement loué */}
          <section className="detail-card" aria-labelledby="detail-articles">
            <div className="detail-card__head">
              <h2 className="detail-card__title" id="detail-articles">
                <span className="detail-card__icon"><BoxIcon /></span>
                Équipement loué
              </h2>
              <span className="detail-card__count">{articleCount} article{articleCount > 1 ? 's' : ''}</span>
            </div>
            <ul className="detail-articles">
              {groupedArticles.map(({ article, quantity }, index) => (
                <li className="detail-article" key={`${article.productSlug}-${index}`}>
                  {article.imageUrl ? (
                    <img className="detail-article__photo" src={article.imageUrl} alt={article.imageAlt ?? ''} />
                  ) : (
                    <span className="detail-article__photo detail-article__photo--empty" aria-hidden="true" />
                  )}
                  <div className="detail-article__info">
                    <p className="detail-article__name-line">
                      <Link className="detail-article__name" to={`${publicPaths.catalogue}/${article.productSlug}`}>
                        {article.productName}
                      </Link>
                      {quantity > 1 && <span className="detail-article__quantity">× {quantity}</span>}
                    </p>
                    <span className="detail-article__badge">Nettoyé à la vapeur 100°C</span>
                    <p className="detail-article__price-line">
                      {quantity > 1 && `${quantity} × `}
                      {euro.format(article.unitPricePerDay)}/jour × {article.rentalDays} jour{article.rentalDays > 1 ? 's' : ''}
                    </p>
                  </div>
                  <p className="detail-article__total">{euro.format(article.totalPrice * quantity)}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="detail-page__side">
          {/* 4. Récapitulatif */}
          <section className="detail-card" aria-labelledby="detail-recap">
            <h2 className="detail-card__title" id="detail-recap">Récapitulatif</h2>
            <dl className="detail-recap">
              <div>
                <dt>Sous-total{days ? ` (${days} jour${days > 1 ? 's' : ''})` : ''}</dt>
                <dd>{euro.format(reservation.subtotal)}</dd>
              </div>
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
                <dt>{isPaid ? `Total payé (${paymentLabel(reservation.payment?.provider ?? '')})` : 'Total à payer'}</dt>
                <dd>{euro.format(reservation.totalPrice)}</dd>
              </div>
            </dl>
            {deposit && (
              <div className="detail-box detail-box--icon">
                <LockIcon />
                <div>
                  <p className="detail-box__label">Caution</p>
                  <p className="detail-box__value detail-box__value--small">
                    {euro.format(deposit.amount)} ({depositTexts[deposit.status]})
                  </p>
                </div>
              </div>
            )}
          </section>

          {/*   5. « Besoin d'aide ? » (lien vers les coordonnées de l'atelier, comme « Contacter » du header). */}
          <section className="detail-help" aria-labelledby="detail-help">
            <h2 id="detail-help"><HelpIcon /> Besoin d’aide ?</h2>
            <p>Une question sur cette location ou besoin de modifier vos dates ?</p>
             <a className="detail-help__button" href="#contact">
              Contacter l’atelier
            </a>
          </section>
        </aside>
      </div>
    </div>
  )
}
