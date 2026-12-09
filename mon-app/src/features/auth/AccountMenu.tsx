// AUTH01 — Menu du bouton « Mon compte » quand quelqu'un est connecté.
// Remplace la modale dans le header : accès au bon espace (famille ou admin) + déconnexion.
//
// Le menu utilise l'attribut HTML natif `popover` : le navigateur l'affiche au-dessus de toute la page
// (le header a `overflow: clip`, un menu classique y serait coupé) et le ferme tout seul
// au clic en dehors ou avec la touche Échap.
import { useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import accountIcon from '../../assets/icons/compte.svg'
import mobileAccountIcon from '../../assets/icons/compte-mobile.svg'
import { spaceForRole, useAuth } from './useAuth'
import './AccountMenu.css'

export default function AccountMenu() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const menuId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ top: 0, right: 0 })
  const [error, setError] = useState('')

  // Sans profil lisible, on considère la personne comme une famille (accès le plus limité).
  const role = profile?.role ?? 'customer'

  /** Place le menu juste sous le bouton, aligné à droite (calculé au moment du clic). */
  function placeMenu() {
    const rect = button.current?.getBoundingClientRect()
    if (rect) setPosition({ top: rect.bottom + 10, right: window.innerWidth - rect.right })
  }

  function closeMenu() {
    panel.current?.hidePopover()
  }

  async function handleSignOut() {
    setError('')
    try {
      await signOut()
      closeMenu()
      navigate('/') // retour à l'accueil une fois la session fermée
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : 'Une erreur est survenue.')
    }
  }

  return (
    <>
      {/* Même apparence que l'ancien lien « Mon compte » du header. `popoverTarget` ouvre/ferme le menu. */}
      <button
        ref={button}
        className="public-header__action auth-account-button"
        type="button"
        aria-label="Mon compte"
        popoverTarget={menuId}
        onClick={placeMenu}
      >
        <picture>
          <source media="(max-width: 1099px)" srcSet={mobileAccountIcon} />
          <img src={accountIcon} alt="" />
        </picture>
      </button>

      <div
        ref={panel}
        id={menuId}
        className="auth-account-menu"
        popover="auto"
        style={{ top: position.top, right: position.right }}
      >
        <p className="auth-account-menu__hello">
          Bonjour{profile?.firstName ? ` ${profile.firstName}` : ''} !
          {role === 'admin' && <span className="auth-account-menu__badge">Admin</span>}
        </p>

        {/* Le « bon espace » dépend du rôle lu dans `profiles`. */}
        <Link className="auth-account-menu__item" to={spaceForRole(role)} onClick={closeMenu}>
          {role === 'admin' ? 'Espace administration' : 'Mon espace'}
        </Link>

        <button className="auth-account-menu__item auth-account-menu__logout" type="button" onClick={handleSignOut}>
          Se déconnecter
        </button>

        {error && <p className="auth-account-menu__error" role="alert">{error}</p>}
      </div>
    </>
  )
}
