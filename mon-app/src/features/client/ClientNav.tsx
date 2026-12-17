// CLIENT — Onglets de l'espace famille, partagés par « Mes réservations » et « Informations personnelles ».
// Même style que NavigationAdmin (classes .nav-client dans MesReservationsPage.css).
// La déconnexion se trouve déjà dans le menu du bouton compte (AccountMenu).
import { NavLink } from 'react-router-dom'
import { publicPaths } from '../../components/layout/publicNavigation'

// Un onglet par page de l'espace famille.
const onglets = [
  { nom: 'Messages', chemin: `${publicPaths.compte}/messages` },
  { nom: 'Mes réservations', chemin: publicPaths.compte },
  { nom: 'Informations personnelles', chemin: `${publicPaths.compte}/informations` },
]

export default function ClientNav() {
  return (
    <nav className="nav-client" aria-label="Espace famille">
      <ul>
        {onglets.map(({ nom, chemin }) => (
          <li key={chemin}>
            {/* end : « Mes réservations » (/compte) n'est pas actif sur /compte/informations */}
            <NavLink to={chemin} end>{nom}</NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
