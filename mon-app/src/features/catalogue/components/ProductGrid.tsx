import type { CatalogueProduct } from '../types/catalogue.types'
import ProductCard from './ProductCard'

export default function ProductGrid({ products, categoryNames, catalogueSearch }: {
  products: CatalogueProduct[]
  categoryNames: Map<string, string>
  catalogueSearch: string
}) {
  return (
    <ul className="catalogue-grid" role="list">
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} categoryName={categoryNames.get(product.categoryId)} catalogueSearch={catalogueSearch} />
        </li>
      ))}
    </ul>
  )
}
