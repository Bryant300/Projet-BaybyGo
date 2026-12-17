import { useId, useState, type FormEvent } from 'react'
import { ageRanges } from '../catalogueCriteria'
import { readRentalPeriod, toBrusselsInput } from '../rentalPeriod'
import type { CatalogueCategory } from '../types/catalogue.types'

interface CatalogueFiltersProps {
  categories: CatalogueCategory[]
  selectedCategories: string[]
  selectedAges: string[]
  start: string
  end: string
  onToggleCategory: (id: string) => void
  onToggleAge: (id: string) => void
  onApplyPeriod: (start: string, end: string) => void
  onReset: () => void
}

export default function CatalogueFilters({
  categories, selectedCategories, selectedAges, start, end,
  onToggleCategory, onToggleAge, onApplyPeriod, onReset,
}: CatalogueFiltersProps) {
  const [dateError, setDateError] = useState('')
  const [expanded, setExpanded] = useState(false)
  // Le calendrier grise les dates passées ; la validation de readRentalPeriod reste la référence.
  const [now] = useState(() => toBrusselsInput(new Date()))
  const formId = useId()
  const hintId = useId()
  const dateErrorId = useId()

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const pickup = String(data.get('pickup') ?? '')
    const dropoff = String(data.get('dropoff') ?? '')
    const period = readRentalPeriod(pickup, dropoff)

    if (period.status === 'invalid') {
      setDateError(period.message)
      return
    }

    setDateError('')
    onApplyPeriod(pickup, dropoff)
  }

  return (
    <aside className="catalogue-filters" aria-label="Filtres du catalogue">
      <button className="catalogue-filters__toggle" type="button" aria-expanded={expanded} aria-controls={formId} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Masquer les filtres' : 'Afficher les filtres'}
      </button>
      <form id={formId} data-expanded={expanded} noValidate onSubmit={apply}>
        <fieldset>
          <legend>Dates de réservation</legend>
          <p id={hintId}>Heure de Belgique</p>
          <label className="catalogue-filters__date">
            Date et heure de retrait
            <input name="pickup" type="datetime-local" min={now} defaultValue={start} aria-describedby={dateError ? dateErrorId : hintId} aria-invalid={Boolean(dateError)} />
          </label>
          <label className="catalogue-filters__date">
            Date et heure de retour
            <input name="dropoff" type="datetime-local" min={now} defaultValue={end} aria-describedby={dateError ? dateErrorId : hintId} aria-invalid={Boolean(dateError)} />
          </label>
          {dateError && <p id={dateErrorId} role="alert">{dateError}</p>}
        </fieldset>
        <fieldset>
          <legend>Catégories</legend>
          {categories.map((category) => (
            <label key={category.id} className="catalogue-filters__choice">
              <input type="checkbox" checked={selectedCategories.includes(category.id)} onChange={() => onToggleCategory(category.id)} />
              <span>{category.name}</span>
              <small aria-label={`${category.products.length} articles`}>{category.products.length}</small>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Âge de l’enfant</legend>
          {ageRanges.map((range) => (
            <label key={range.id} className="catalogue-filters__choice">
              <input type="checkbox" checked={selectedAges.includes(range.id)} onChange={() => onToggleAge(range.id)} />
              <span>{range.label}</span>
            </label>
          ))}
          <p>Un âge de la tranche doit être compatible. Les articles dont les limites d’âge sont incomplètes sont exclus.</p>
        </fieldset>
        <button className="catalogue-filter-submit" type="submit">Rechercher sur la période</button>
        <button className="catalogue-filter-reset" type="button" onClick={onReset}>Réinitialiser les filtres</button>
      </form>
    </aside>
  )
}
