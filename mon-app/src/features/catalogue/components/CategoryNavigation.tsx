import CataloguePhoto from './CataloguePhoto'
import type { CatalogueCategory } from '../types/catalogue.types'

interface CategoryNavigationProps {
  categories: CatalogueCategory[]
  selected: string[]
  onToggle: (id: string) => void
}

const categoryOrder = new Map([
  'poussettes', 'sieges-auto', 'lits', 'chaises-hautes', 'portage', 'transats',
  'sport', 'jeux', 'bain', 'accessoires',
].map((slug, index) => [slug, index]))

export default function CategoryNavigation({ categories, selected, onToggle }: CategoryNavigationProps) {
  const orderedCategories = [...categories].sort((a, b) => (
    (categoryOrder.get(a.slug) ?? categoryOrder.size) - (categoryOrder.get(b.slug) ?? categoryOrder.size)
  ))

  return (
    <section className="catalogue-categories" aria-label="Catégories du catalogue">
      <ul role="list">
        {orderedCategories.map((category) => (
          <li key={category.id}>
            <button type="button" aria-pressed={selected.includes(category.id)} onClick={() => onToggle(category.id)}>
              <CataloguePhoto image={category.imageUrl ? { src: category.imageUrl, alt: '' } : null} decorative />
              <span>{category.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
