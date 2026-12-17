import type { CatalogueProduct } from '../types/catalogue.types'
import ProductCard from './ProductCard'

export default function ProductGrid({ products, categoryNames, catalogueSearch, stock }: {
  products: CatalogueProduct[]
  categoryNames: Map<string, string>
  catalogueSearch: string
  stock?: Map<string, number> | null
}) {
  return (
    <ul className="catalogue-grid" role="list">
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} availableStock={stock?.get(product.id)} categoryName={categoryNames.get(product.categoryId)} catalogueSearch={catalogueSearch} />
        </li>
      ))}
    </ul>
  )
}
