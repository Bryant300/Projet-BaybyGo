const brusselsClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Brussels',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function toBrusselsInput(date: Date) {
  return brusselsClock.format(date).replace(' ', 'T')
}

export function brusselsInstant(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const wallTime = new Date(`${value}:00Z`)
  if (Number.isNaN(wallTime.getTime())) return null

  // Relever les décalages de part et d’autre du jour couvre les changements d’heure.
  const day = 86_400_000
  const offsets = new Set([-day, day].map((delta) => {
    const instant = wallTime.getTime() + delta
    const localAsUtc = Date.parse(`${brusselsClock.format(instant).replace(' ', 'T')}:00Z`)
    return localAsUtc - instant
  }))
  const matches = [...offsets]
    .filter(Number.isFinite)
    .map((offset) => new Date(wallTime.getTime() - offset))
    .filter((instant) => toBrusselsInput(instant) === value)

  return matches.length === 1 ? matches[0].toISOString() : null
}

export function readRentalPeriod(start: string, end: string, now = Date.now()) {
  if (!start && !end) return { status: 'none' } as const
  if (!start || !end) return { status: 'invalid', message: 'Renseignez le retrait et le retour.' } as const

  const startAt = brusselsInstant(start)
  const endAt = brusselsInstant(end)
  if (!startAt || !endAt) {
    return { status: 'invalid', message: 'Choisissez des dates et des heures valides en Belgique, hors changement d’heure ambigu.' } as const
  }
  if (Date.parse(startAt) < now) return { status: 'invalid', message: 'Le retrait doit être dans le futur.' } as const
  if (endAt <= startAt) return { status: 'invalid', message: 'Le retour doit être après le retrait.' } as const
  return { status: 'valid', startAt, endAt } as const
}
