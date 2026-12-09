import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { isSupabaseConfigured } from '../../lib/supabase'
import CategoryNavigation from './components/CategoryNavigation'
import ProductGrid from './components/ProductGrid'
import CataloguePagination from './components/CataloguePagination'
import CatalogueFilters from './components/CatalogueFilters'
import CatalogueSearch from './components/CatalogueSearch'
import { ageRanges, filterCatalogue } from './catalogueCriteria'
import { readRentalPeriod } from './rentalPeriod'
import { fetchAvailableProductIds, fetchCatalogue } from './services/catalogueService'
import type { CatalogueCategory } from './types/catalogue.types'
import './CataloguePage.css'

type CatalogueState =
  | { status: 'unconfigured' | 'loading' | 'error' }
  | { status: 'loaded'; categories: CatalogueCategory[] }

const itemsPerPage = 6
const nameOrder = new Intl.Collator('fr-BE', { sensitivity: 'base' })

type AvailabilityState = {
  key: string
  ids: ReadonlySet<string> | null
}

export default function CataloguePage() {
  const [catalogue, setCatalogue] = useState<CatalogueState>({
    status: isSupabaseConfigured ? 'loading' : 'unconfigured',
  })
  const [attempt, setAttempt] = useState(0)
  const [availability, setAvailability] = useState<AvailabilityState>()
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0)
  const [resetCount, setResetCount] = useState(0)
  const [params, setParams] = useSearchParams()
  const resultTitle = useRef<HTMLHeadingElement>(null)

  const start = params.get('retrait') ?? ''
  const end = params.get('retour') ?? ''
  const period = readRentalPeriod(start, end)
  const startAt = period.status === 'valid' ? period.startAt : null
  const endAt = period.status === 'valid' ? period.endAt : null
  const periodKey = startAt && endAt ? `${startAt}/${endAt}/${availabilityAttempt}` : null

  useEffect(() => {
    if (!isSupabaseConfigured) return

    const request = new AbortController()
    fetchCatalogue(request.signal).then(
      (categories) => {
        if (!request.signal.aborted) setCatalogue({ status: 'loaded', categories })
      },
      () => {
        if (!request.signal.aborted) setCatalogue({ status: 'error' })
      },
    )
    return () => request.abort()
  }, [attempt])

  useEffect(() => {
    if (!isSupabaseConfigured || !startAt || !endAt || !periodKey) return

    const request = new AbortController()
    fetchAvailableProductIds(startAt, endAt, request.signal).then(
      (ids) => {
        if (!request.signal.aborted) setAvailability({ key: periodKey, ids })
      },
      () => {
        if (!request.signal.aborted) setAvailability({ key: periodKey, ids: null })
      },
    )
    return () => request.abort()
  }, [startAt, endAt, periodKey])

  const categories = catalogue.status === 'loaded' ? catalogue.categories : []
  const selected = params.getAll('categorie').filter((id) => categories.some((category) => category.id === id))
  const ages = params.getAll('age').filter((id) => ageRanges.some((range) => range.id === id))
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]))
  const allProducts = categories.flatMap((category) => category.products)
  const descending = params.get('tri') === 'za'
  const periodResult = periodKey && availability?.key === periodKey ? availability : undefined
  const checkingAvailability = Boolean(periodKey && !periodResult)
  const products = filterCatalogue(allProducts, {
    categories: selected,
    ages,
    query: params.get('q') ?? '',
    availableIds: periodResult?.ids ?? null,
  })
    .sort((a, b) => (descending ? -1 : 1) * nameOrder.compare(a.name, b.name) || a.id.localeCompare(b.id))
  const pageCount = Math.max(1, Math.ceil(products.length / itemsPerPage))
  const rawPage = Number(params.get('page'))
  const page = Number.isSafeInteger(rawPage) ? Math.min(pageCount, Math.max(1, rawPage)) : 1
  const offset = (page - 1) * itemsPerPage
  const visibleProducts = products.slice(offset, offset + itemsPerPage)

  function updateCriteria(change: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(params)
    change(next)
    next.delete('page')
    setParams(next)
  }

  function toggleFilter(field: 'categorie' | 'age', id: string) {
    updateCriteria((next) => {
      if (next.getAll(field).includes(id)) next.delete(field, id)
      else next.append(field, id)
    })
  }

  function changeSort(value: string) {
    updateCriteria((next) => {
      if (value === 'za') next.set('tri', value)
      else next.delete('tri')
    })
  }

  function applyPeriod(pickup: string, dropoff: string) {
    updateCriteria((next) => {
      if (pickup && dropoff) {
        next.set('retrait', pickup)
        next.set('retour', dropoff)
      } else {
        next.delete('retrait')
        next.delete('retour')
      }
    })
    setAvailabilityAttempt((previous) => previous + 1)
    resultTitle.current?.focus()
  }

  function reset() {
    setParams(new URLSearchParams())
    setResetCount((previous) => previous + 1)
    resultTitle.current?.focus()
  }

  function changePage(number: number) {
    const next = new URLSearchParams(params)
    if (number === 1) next.delete('page')
    else next.set('page', String(number))
    setParams(next)
    resultTitle.current?.focus()
  }

  function retry() {
    setCatalogue({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }

  return (
    <div className="catalogue-page">
      <h1 className="catalogue-title">Catalogue</h1>
      <CatalogueSearch />

      {catalogue.status === 'unconfigured' && (
        <p className="catalogue-status">La connexion à Supabase doit être configurée pour afficher le catalogue.</p>
      )}
      {catalogue.status === 'loading' && (
        <p className="catalogue-status" role="status">Chargement du catalogue…</p>
      )}
      {catalogue.status === 'error' && (
        <div className="catalogue-status">
          <p role="alert">Impossible de charger le catalogue pour le moment.</p>
          <button type="button" onClick={retry}>Réessayer</button>
        </div>
      )}
      {catalogue.status === 'loaded' && (
        <>
          {categories.length > 0 && <CategoryNavigation categories={categories} selected={selected} onToggle={(id) => toggleFilter('categorie', id)} />}
          {(allProducts.length > 0 || categories.some((category) => category.imageUrl)) && (
            <p className="catalogue-visual-notice">Visuels illustratifs, non contractuels.</p>
          )}
          <div className="catalogue-toolbar">
            <h2 ref={resultTitle} tabIndex={-1} aria-live="polite">
              {checkingAvailability ? 'Vérification des disponibilités…' : `${products.length} ${products.length === 1 ? 'équipement' : 'équipements'}`}
            </h2>
            <label>
              Trier par
              <select value={descending ? 'za' : 'az'} onChange={(event) => changeSort(event.target.value)}>
                <option value="az">Nom (A–Z)</option>
                <option value="za">Nom (Z–A)</option>
              </select>
            </label>
          </div>
          <div className="catalogue-layout">
            <CatalogueFilters
              key={`${start}/${end}/${resetCount}`}
              categories={categories}
              selectedCategories={selected}
              selectedAges={ages}
              start={start}
              end={end}
              onToggleCategory={(id) => toggleFilter('categorie', id)}
              onToggleAge={(id) => toggleFilter('age', id)}
              onApplyPeriod={applyPeriod}
              onReset={reset}
            />
            <div className="catalogue-results">
              {period.status === 'invalid' && <p className="catalogue-status" role="alert">{period.message} Le filtre de période est inactif.</p>}
              {periodResult?.ids === null && (
                <div className="catalogue-status">
                  <p role="alert">La disponibilité est impossible à vérifier. Les résultats s’affichent sans le filtre de période.</p>
                  <button type="button" onClick={() => setAvailabilityAttempt((previous) => previous + 1)}>Réessayer</button>
                </div>
              )}
              {checkingAvailability ? (
                <p className="catalogue-status" role="status">Recherche pour la période choisie…</p>
              ) : visibleProducts.length ? (
                <ProductGrid products={visibleProducts} categoryNames={categoryNames} catalogueSearch={params.toString()} />
              ) : (
                <p className="catalogue-status">{allProducts.length ? 'Aucun article ne correspond à vos critères.' : 'Le catalogue ne contient aucun article pour le moment.'}</p>
              )}
            </div>
          </div>
          {!checkingAvailability && products.length > 0 && (
            <div className="catalogue-bottom">
              <p>Affichage de {offset + 1} à {offset + visibleProducts.length} sur {products.length}</p>
              {pageCount > 1 && <CataloguePagination page={page} pageCount={pageCount} onChange={changePage} />}
            </div>
          )}
        </>
      )}
    </div>
  )
}
