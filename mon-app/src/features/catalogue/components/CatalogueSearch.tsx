import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import searchIcon from '../../../assets/icons/recherche.svg'
import { publicPaths } from '../../../components/layout/publicNavigation'

export default function CatalogueSearch({ header = false }: { header?: boolean }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState('')
  const inCatalogue = pathname.replace(/\/$/, '') === publicPaths.catalogue
  const query = inCatalogue ? params.get('q') ?? '' : draft

  function changeQuery(value: string) {
    if (!inCatalogue) {
      setDraft(value)
      return
    }
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    next.delete('page')
    setParams(next, { replace: true })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inCatalogue) return

    const next = new URLSearchParams()
    if (draft.trim()) next.set('q', draft.trim())
    navigate({ pathname: publicPaths.catalogue, search: next.toString() })
    setDraft('')
  }

  return (
    <form className={header ? 'public-header__search-preview catalogue-search--header' : 'catalogue-search'} role="search" aria-label={header ? 'Recherche dans l’en-tête' : 'Recherche dans le catalogue'} onSubmit={submit}>
      <button type="submit" aria-label="Rechercher"><img src={searchIcon} alt="" /></button>
      <input
        type="search"
        aria-label={header ? 'Rechercher dans le catalogue' : 'Nom, marque ou description'}
        placeholder={header ? 'Rechercher' : 'Rechercher un équipement'}
        value={query}
        onChange={(event) => changeQuery(event.target.value)}
      />
    </form>
  )
}
