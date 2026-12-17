import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { publicPaths } from '../../components/layout/publicNavigation'
import ProductReviews from '../avis/components/ProductReviews'
import { isSupabaseConfigured } from '../../lib/supabase'
import ProductCharacteristics from './components/ProductCharacteristics'
import ProductGallery from './components/ProductGallery'
import { fetchProductDetails } from './services/catalogueService'
import { formatDailyPrice } from './dailyPrice'
import type { ProductDetails } from './types/catalogue.types'
import './ProductDetailPage.css'

interface ProductDetailSlots {
  renderPricing?: (product: ProductDetails) => ReactNode
  renderAvailability?: (product: ProductDetails) => ReactNode
}

type DetailState =
  | { status: 'unconfigured' | 'loading' | 'error' | 'missing' }
  | { status: 'loaded'; product: ProductDetails }

export default function ProductDetailPage(slots: ProductDetailSlots) {
  const { slug = '' } = useParams()
  return <ProductDetail key={slug} slug={slug} {...slots} />
}

function ProductDetail({ slug, renderPricing, renderAvailability }: ProductDetailSlots & { slug: string }) {
  const [state, setState] = useState<DetailState>({
    status: isSupabaseConfigured ? 'loading' : 'unconfigured',
  })
  const [attempt, setAttempt] = useState(0)
  const { state: navigation } = useLocation()
  const catalogueSearch = typeof navigation?.catalogueSearch === 'string' ? navigation.catalogueSearch : ''

  useEffect(() => {
    if (!isSupabaseConfigured) return

    const request = new AbortController()
    fetchProductDetails(slug, request.signal).then(
      (product) => {
        if (!request.signal.aborted) setState(product ? { status: 'loaded', product } : { status: 'missing' })
      },
      () => {
        if (!request.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => request.abort()
  }, [slug, attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }

  return (
    <div className="product-detail">
      <Link to={{ pathname: publicPaths.catalogue, search: catalogueSearch }} className="product-detail__back">
        ← Retour au catalogue
      </Link>
      {state.status === 'loaded' ? (
        <article>
          <div className="product-detail__overview">
            <header>
              <p>{state.product.category.name}</p>
              <h1>{state.product.name}</h1>
              {state.product.brand && <p className="product-detail__brand">{state.product.brand}</p>}
              <p>{state.product.description?.trim() || state.product.short_description?.trim() || 'Description non renseignée.'}</p>
              {renderPricing ? renderPricing(state.product) : (
                <strong className="product-detail__price">{formatDailyPrice(state.product.price_per_day)}</strong>
              )}
              {renderAvailability?.(state.product)}
            </header>
            <ProductGallery images={state.product.images} />
          </div>
          <ProductCharacteristics product={state.product} />
          <ProductReviews key={state.product.id} productId={state.product.id} />
        </article>
      ) : (
        <div className="catalogue-status">
          <h1>{state.status === 'missing' ? 'Produit introuvable' : 'Fiche produit'}</h1>
          {state.status === 'loading' && <p role="status">Chargement de la fiche…</p>}
          {state.status === 'missing' && <p>Cet article est introuvable dans le catalogue.</p>}
          {state.status === 'unconfigured' && <p>La connexion à Supabase doit être configurée pour afficher la fiche.</p>}
          {state.status === 'error' && (
            <>
              <p role="alert">Impossible de charger la fiche pour le moment.</p>
              <button type="button" onClick={retry}>Réessayer</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
