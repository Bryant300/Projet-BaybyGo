import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import logo from '../../assets/images/logo-header.svg'
import mobileLogo from '../../assets/images/logo-mobile.svg'
import accountIcon from '../../assets/icons/compte.svg'
import mobileAccountIcon from '../../assets/icons/compte-mobile.svg'
import basketIcon from '../../assets/icons/panier.svg'
import mobileBasketIcon from '../../assets/icons/panier-mobile.svg'
import menuIcon from '../../assets/icons/menu.svg'
import searchIcon from '../../assets/icons/recherche.svg'
import { publicPaths } from './publicNavigation'

interface HeaderProps {
  search?: ReactNode
  account?: ReactNode
}

function NavigationLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="public-header__links">
      <li><NavLink to={publicPaths.accueil} end onClick={onNavigate}>Accueil</NavLink></li>
      <li><NavLink to={publicPaths.catalogue} onClick={onNavigate}>Catalogue</NavLink></li>
      <li><NavLink to={publicPaths.securite} onClick={onNavigate}>Hygiène &amp; Sécurité</NavLink></li>
      {onNavigate && (
        <>
          <li><NavLink to={publicPaths.fonctionnement} onClick={onNavigate}>Comment ça marche</NavLink></li>
          <li><NavLink to={publicPaths.faq} onClick={onNavigate}>FAQ</NavLink></li>
        </>
      )}
      <li><NavLink to={publicPaths.contact} onClick={onNavigate}>Contacter</NavLink></li>
    </ul>
  )
}

export default function Header({ search, account }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuId = useId()
  const menuButton = useRef<HTMLButtonElement>(null)

  const mobileNav = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const desktop = window.matchMedia('(min-width: 1100px)')
    function closeOutside(event: Event) {
      const target = event.target
      if (target instanceof Node && !mobileNav.current?.contains(target) && !menuButton.current?.contains(target)) {
        closeMenu()
      }
    }

    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    desktop.addEventListener('change', closeMenu)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      desktop.removeEventListener('change', closeMenu)
    }
  }, [menuOpen])

  function closeMenu() {
    setMenuOpen(false)
  }

  function handleMenuKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && menuOpen) {
      closeMenu()
      menuButton.current?.focus()
    }
  }

  return (
    <header className="public-header" onKeyDown={handleMenuKey}>
      <span className="public-header__awning" aria-hidden="true" />
      <div className="public-header__bar">
        <div className="public-header__row">
          <Link className="public-header__brand" to={publicPaths.accueil} onClick={closeMenu}>
            <picture>
              <source media="(max-width: 1099px)" srcSet={mobileLogo} />
              <img src={logo} alt="Baby GO, accueil" width="71" height="44" />
            </picture>
          </Link>
          <nav className="public-header__desktop-nav" aria-label="Navigation principale">
            <NavigationLinks />
          </nav>
          <div className="public-header__search">
            {search ?? (
              <div className="public-header__search-preview">
                <img src={searchIcon} alt="" />
                <input type="search" aria-label="Rechercher dans le catalogue" placeholder="Rechercher" disabled />
              </div>
            )}
          </div>
          <div className="public-header__actions">
             {account ?? (
            <Link className="public-header__action" to={publicPaths.compte} aria-label="Mon compte" onClick={closeMenu}>
              <picture>
                <source media="(max-width: 1099px)" srcSet={mobileAccountIcon} />
                <img src={accountIcon} alt="" />
              </picture>
            </Link>
            )}
            <Link className="public-header__action" to={publicPaths.compte} aria-label="Mes réservations" onClick={closeMenu}>
              <picture>
                <source media="(max-width: 1099px)" srcSet={mobileBasketIcon} />
                <img src={basketIcon} alt="" />
              </picture>
            </Link>
            <button
              className="public-header__action public-header__menu-button"
              type="button"
              ref={menuButton}
              aria-controls={menuId}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <span aria-hidden="true">×</span> : <img src={menuIcon} alt="" />}
            </button>
          </div>
        </div>
        <nav
          ref={mobileNav}
          className="public-header__mobile-nav"
          id={menuId}
          aria-label="Navigation principale"
          hidden={!menuOpen}
          onSubmit={closeMenu}
        >
          {search}
          <NavigationLinks onNavigate={closeMenu} />
        </nav>
      </div>
    </header>
  )
}
