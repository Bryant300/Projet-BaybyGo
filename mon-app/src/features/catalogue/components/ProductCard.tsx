import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import type { CatalogueProduct } from '../types/catalogue.types'
import { formatDailyPrice } from '../dailyPrice'
import AvailabilityStatus from '../../reservations/components/AvailabilityStatus'
import CataloguePhoto from './CataloguePhoto'

export default function ProductCard({ product, categoryName, catalogueSearch, availableStock }: {
  product: CatalogueProduct
  categoryName?: string
  catalogueSearch: string
  availableStock?: number
}) {
  const filters = new URLSearchParams(catalogueSearch)
  const dates = new URLSearchParams()
  for (const field of ['retrait', 'retour']) {
    const value = filters.get(field)
    if (value) dates.set(field, value)
  }

  return (
    <article className="catalogue-card">
      <CataloguePhoto image={product.image} />
      {categoryName && <p className="catalogue-card__category">{categoryName}</p>}
      <h3>{product.name}</h3>
      {availableStock !== undefined && <AvailabilityStatus quantiteDisponible={availableStock} />}
      <div className="catalogue-card__bottom">
        <strong>{formatDailyPrice(product.pricePerDay)}</strong>
        <Link
          className="catalogue-card__link"
          to={{ pathname: `${publicPaths.catalogue}/${encodeURIComponent(product.slug)}`, search: dates.toString() }}
          state={{ catalogueSearch }}
          aria-label={`Voir la fiche · ${product.name}`}
        >
          Voir la fiche
        </Link>
      </div>
    </article>
  )
}
