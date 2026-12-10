// CLIENT01 — Page « Mon compte » : réservations de la famille connectée (maquette Figma « Clients' space »).
//
// Contenu :
//   1. visiteur non connecté → invitation à se connecter ;
//   2. « Bonjour, Prénom Nom » + navigation de l'espace famille (même style que NavigationAdmin) ;
//   3. compteurs « Réservations à venir » et « Locations en cours » ;
//   4. liste des réservations (photo, article, référence, dates, statut) ;
//   5. états chargement / erreur / liste vide.
// Les données viennent de services/clientService.ts (fonction serveur get_my_reservations).
import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { publicPaths } from '../../components/layout/publicNavigation'
import { useAuth } from '../auth/useAuth'
import { getMyName, getMyReservations, groupArticles, statusLabels, type ClientReservation } from './services/clientService'
import './MesReservationsPage.css'

// Dates en français de Belgique : « 5 déc. 2026 » et « 5 décembre ».
const shortDate = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', year: 'numeric' })
const longDate = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long' })

// Onglets de l'espace famille, sur le modèle de NavigationAdmin (un onglet par page qui existe).
// La déconnexion se trouve déjà dans le menu du bouton compte (AccountMenu).
const onglets = [
  { nom: 'Mes réservations', chemin: publicPaths.compte },
]

/**
 * Titre d'une réservation : premier article (× quantité s'il y a plusieurs exemplaires identiques),
 * + le nombre d'autres articles.
 */
function reservationTitle(reservation: ClientReservation): string {
  const [first, ...others] = groupArticles(reservation.articles)
  if (!first) return 'Réservation'
  const name = first.quantity > 1 ? `${first.article.productName} × ${first.quantity}` : first.article.productName
  const otherCount = others.reduce((total, group) => total + group.quantity, 0)
  return otherCount > 0 ? `${name} + ${otherCount} article${otherCount > 1 ? 's' : ''}` : name
}

/** Ce qui est chargé pour un compte. */
interface LoadResult {
  userId: string
  reservations: ClientReservation[]
  name: { firstName: string | null; lastName: string | null }
  error: string
  loadedAt: number
}

export default function MesReservationsPage() {
  const { session, loading: sessionLoading } = useAuth()
  const userId = session?.user.id

  // Résultat du dernier chargement, mémorisé avec le compte concerné et l'heure du chargement.
  const [result, setResult] = useState<LoadResult | null>(null)

  // Chargement des réservations et du nom dès que l'on sait qui est connecté.
  useEffect(() => {
    if (!userId) return
    let cancelled = false

    Promise.all([getMyReservations(), getMyName(userId)])
      .then(([reservations, name]) => {
        if (!cancelled) setResult({ userId, reservations, name, error: '', loadedAt: Date.now() })
      })
      .catch((loadError) => {
        if (cancelled) return
        const error = loadError instanceof Error ? loadError.message : 'Une erreur est survenue.'
        setResult({ userId, reservations: [], name: { firstName: null, lastName: null }, error, loadedAt: Date.now() })
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  // Tant que le résultat ne correspond pas au compte connecté, on est en chargement.
  const current = result && result.userId === userId ? result : null
  const loading = current === null
  const reservations = current?.reservations ?? []
  const name = current?.name ?? { firstName: null, lastName: null }
  const error = current?.error ?? ''

  // 1. Session en cours de vérification
  if (sessionLoading) {
    return <div className="client-page"><p className="client-page__state" role="status">Chargement…</p></div>
  }

  // 1. Visiteur non connecté
  if (!session) {
    return (
      <div className="client-page">
        <div className="client-page__guest">
          <h1>Mon compte</h1>
          <p>Connectez-vous pour retrouver vos réservations. Cliquez sur l’icône compte en haut de la page.</p>
          <Link className="client-page__button" to={publicPaths.catalogue}>Découvrir le catalogue</Link>
        </div>
      </div>
    )
  }

  // 3. Compteurs (calculés à partir de la liste, par rapport à l'heure du chargement)
  const now = new Date(current?.loadedAt ?? 0)
  const upcoming = reservations
    .filter((r) => (r.status === 'pending' || r.status === 'confirmed') && r.pickupAt >= now)
    .sort((a, b) => a.pickupAt.getTime() - b.pickupAt.getTime())
  const inProgress = reservations
    .filter((r) => r.status === 'in_progress')
    .sort((a, b) => a.returnAt.getTime() - b.returnAt.getTime())

  // Nom : d'abord le profil ; sinon les informations saisies à l'inscription (métadonnées Supabase),
  // car le profil reste vide quand la confirmation par e-mail est activée.
  const metadata = session.user.user_metadata as { first_name?: string; last_name?: string }
  const fullName = [name.firstName ?? metadata.first_name, name.lastName ?? metadata.last_name]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="client-page">
      {/* 2. Salutation */}
      <header className="client-page__header">
        <h1>Bonjour{fullName ? `, ${fullName}` : ''}</h1>
        <p>Retrouvez vos locations en cours et vos prochaines réservations.</p>
      </header>

      {/* Navigation de l'espace famille (« Informations personnelles » : ticket suivant) */}
      <nav className="nav-client" aria-label="Espace famille">
        <ul>
          {onglets.map(({ nom, chemin }) => (
            <li key={chemin}>
              <NavLink to={chemin} end>{nom}</NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {loading && <p className="client-page__state" role="status">Chargement de vos réservations…</p>}
      {!loading && error && <p className="client-page__error" role="alert">{error}</p>}

      {!loading && !error && (
        <>
          {/* 3. Compteurs */}
          <section className="client-page__stats" aria-label="Résumé">
            <article className="client-stat">
              <h2>Réservations à venir</h2>
              <p className="client-stat__value">{upcoming.length}</p>
              <p className="client-stat__hint">
                {upcoming[0] ? `Prochain retrait : ${longDate.format(upcoming[0].pickupAt)}` : 'Aucun retrait prévu'}
              </p>
            </article>
            <article className="client-stat">
              <h2>Locations en cours</h2>
              <p className="client-stat__value">{inProgress.length}</p>
              <p className="client-stat__hint">
                {inProgress[0] ? `Retour prévu le ${longDate.format(inProgress[0].returnAt)}` : 'Aucune location en cours'}
              </p>
            </article>
          </section>

          {/* 4. Liste des réservations */}
          <section className="client-page__list" aria-labelledby="client-reservations-title">
            <div className="client-page__list-head">
              <h2 id="client-reservations-title">Mes réservations</h2>
              <Link className="client-page__button" to={publicPaths.catalogue}>Nouvelle réservation</Link>
            </div>

            {reservations.length === 0 ? (
              // 5. Liste vide
              <p className="client-page__empty">
                Vous n’avez pas encore de réservation. Parcourez le catalogue pour louer votre premier article.
              </p>
            ) : (
              <ul className="client-reservations">
                {reservations.map((reservation) => {
                  const photo = reservation.articles[0]
                  return (
                    <li className="client-reservation" key={reservation.id}>
                      {photo?.imageUrl ? (
                        <img className="client-reservation__photo" src={photo.imageUrl} alt={photo.imageAlt ?? ''} />
                      ) : (
                        <span className="client-reservation__photo client-reservation__photo--empty" aria-hidden="true" />
                      )}
                      <div className="client-reservation__info">
                        <h3>{reservationTitle(reservation)}</h3>
                        <p className="client-reservation__meta">
                          #{reservation.reference} · {shortDate.format(reservation.pickupAt)} – {shortDate.format(reservation.returnAt)}
                        </p>
                        <span className={`client-status client-status--${reservation.status}`}>
                          {statusLabels[reservation.status]}
                        </span>
                      </div>
                      {/* Vers la page de détail de la réservation (contenu : ticket suivant). */}
                      <Link
                        className="client-reservation__detail"
                        to={`${publicPaths.compte}/reservations/${reservation.id}`}
                        aria-label={`Voir le détail de la réservation ${reservation.reference}`}
                      >
                        Voir le détail
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
