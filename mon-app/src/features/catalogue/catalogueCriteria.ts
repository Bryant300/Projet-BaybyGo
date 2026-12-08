import type { CatalogueProduct } from './types/catalogue.types'

export const ageRanges = [
  { id: '0-3', label: '0–3 mois', min: 0, end: 3 },
  { id: '3-12', label: '3–12 mois', min: 3, end: 12 },
  { id: '12-36', label: '1–3 ans', min: 12, end: 36 },
  { id: '36-plus', label: '3 ans et plus', min: 36, end: Infinity },
]

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr-BE')
}

export function filterCatalogue(products: CatalogueProduct[], criteria: {
  categories: string[]
  ages: string[]
  query: string
  availableIds: ReadonlySet<string> | null
}) {
  const terms = normalize(criteria.query).trim().split(/\s+/).filter(Boolean)
  const ranges = ageRanges.filter(({ id }) => criteria.ages.includes(id))

  return products.filter((product) => {
    if (criteria.categories.length && !criteria.categories.includes(product.categoryId)) return false
    if (criteria.availableIds && !criteria.availableIds.has(product.id)) return false
    if (ranges.length > 0) {
      const { minAgeMonths: min, maxAgeMonths: max } = product
      if (min === null || max === null || !ranges.some((range) => min < range.end && max >= range.min)) return false
    }

    const text = normalize([product.name, product.brand, product.shortDescription, product.description].filter(Boolean).join(' '))
    return terms.every((term) => text.includes(term))
  })
}
