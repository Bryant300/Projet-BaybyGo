const euros = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' })

export function formatDailyPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value < 0) return 'Tarif indisponible'
  return `${euros.format(value)} / jour`
}
