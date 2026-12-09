import { useEffect, useRef, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from './Header'
import Footer from './Footer'
import './PublicLayout.css'

interface PublicLayoutProps {
  search?: ReactNode
  newsletter?: ReactNode
  account?: ReactNode
}

export default function PublicLayout({ search, newsletter, account }: PublicLayoutProps) {
  const { pathname, hash } = useLocation()
  const previousPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (previousPath.current !== pathname) {
      previousPath.current = pathname
      if (!hash) {
        main.current?.focus({ preventScroll: true })
        window.scrollTo(0, 0)
      }
    }
  }, [pathname, hash])

  return (
    <div className="public-layout">
      <a className="public-layout__skip" href="#public-main">Aller au contenu</a>
      <Header search={search} account={account} />
      <main className="public-layout__main" id="public-main" tabIndex={-1} ref={main}>
        <Outlet />
      </main>
      <Footer newsletter={newsletter} />
    </div>
  )
}
