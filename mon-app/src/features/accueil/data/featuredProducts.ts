import type { CatalogueCategory } from '../../catalogue/types/catalogue.types'

export function selectFeaturedProducts(categories: CatalogueCategory[]) {
  const withProducts = categories.filter((category) => category.products.length > 0)
  const selection = withProducts.map((category) => category.products[0])
  if (selection.length < 4) {
    selection.push(...withProducts.flatMap((category) => category.products.slice(1)))
  }
  return selection.slice(0, 4)
}
