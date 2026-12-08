import CataloguePhoto from './CataloguePhoto'
import type { CatalogueCategory } from '../types/catalogue.types'

interface CategoryNavigationProps {
  categories: CatalogueCategory[]
  selected: string[]
  onToggle: (id: string) => void
}

export default function CategoryNavigation({ categories, selected, onToggle }: CategoryNavigationProps) {
  return (
    <section className="catalogue-categories" aria-label="Catégories du catalogue">
      <ul role="list">
        {categories.map((category) => (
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
