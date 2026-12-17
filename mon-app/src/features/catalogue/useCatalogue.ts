import { useEffect, useState } from 'react'
import { isSupabaseConfigured } from '../../lib/supabase'
import { fetchCatalogue, fetchProductAvailability } from './services/catalogueService'
import type { CatalogueCategory } from './types/catalogue.types'
import { readRentalPeriod } from './rentalPeriod'

type CatalogueState =
  | { status: 'unconfigured' | 'loading' | 'error' }
  | { status: 'loaded'; categories: CatalogueCategory[] }

export function useCatalogue() {
  const [catalogue, setCatalogue] = useState<CatalogueState>({
    status: isSupabaseConfigured ? 'loading' : 'unconfigured',
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isSupabaseConfigured) return

    const request = new AbortController()
    fetchCatalogue(request.signal).then(
      (categories) => {
        if (!request.signal.aborted) setCatalogue({ status: 'loaded', categories })
      },
      () => {
        if (!request.signal.aborted) setCatalogue({ status: 'error' })
      },
    )
    return () => request.abort()
  }, [attempt])

  function retry() {
    setCatalogue({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }

  return { catalogue, retry }
}

export function useCatalogueStock(start: string, end: string) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; stock: Map<string, number> | null }>()
  const period = readRentalPeriod(start, end)
  const startAt = period.status === 'valid' ? period.startAt : null
  const endAt = period.status === 'valid' ? period.endAt : null
  const key = startAt && endAt ? `${startAt}/${endAt}/${attempt}` : null

  useEffect(() => {
    if (!isSupabaseConfigured || !startAt || !endAt || !key) return

    const request = new AbortController()
    fetchProductAvailability(startAt, endAt, request.signal).then(
      (stock) => {
        if (!request.signal.aborted) setResult({ key, stock })
      },
      () => {
        if (!request.signal.aborted) setResult({ key, stock: null })
      },
    )
    return () => request.abort()
  }, [startAt, endAt, key])

  const stock = result?.key === key ? result.stock : undefined
  return {
    period,
    stock,
    checkingAvailability: Boolean(key && stock === undefined && isSupabaseConfigured),
    retryStock: () => setAttempt((previous) => previous + 1),
  }
}
