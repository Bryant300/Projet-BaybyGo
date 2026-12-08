import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import type { CatalogueProduct } from '../types/catalogue.types'
import CataloguePhoto from './CataloguePhoto'

export default function ProductCard({ product, categoryName, catalogueSearch }: {
  product: CatalogueProduct
  categoryName?: string
  catalogueSearch: string
}) {
  return (
    <article className="catalogue-card">
      <CataloguePhoto image={product.image} />
      {categoryName && <p className="catalogue-card__category">{categoryName}</p>}
      <h3>{product.name}</h3>
      <Link
        className="catalogue-card__link"
        to={`${publicPaths.catalogue}/${encodeURIComponent(product.slug)}`}
        state={{ catalogueSearch }}
        aria-label={`Voir la fiche · ${product.name}`}
      >
        Voir la fiche
      </Link>
    </article>
  )
}
