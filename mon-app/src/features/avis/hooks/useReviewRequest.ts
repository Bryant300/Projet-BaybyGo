import { useEffect, useState } from 'react'

type ReviewResult<T> = { status: 'loading' | 'error' } | { status: 'loaded'; data: T }

export function useReviewRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [response, setResponse] = useState<{ load: typeof load; attempt: number; result: ReviewResult<T> }>()

  useEffect(() => {
    const request = new AbortController()
    load(request.signal).then(
      (data) => {
        if (!request.signal.aborted) setResponse({ load, attempt, result: { status: 'loaded', data } })
      },
      () => {
        if (!request.signal.aborted) setResponse({ load, attempt, result: { status: 'error' } })
      },
    )
    return () => request.abort()
  }, [load, attempt])

  const result: ReviewResult<T> = response?.load === load && response.attempt === attempt
    ? response.result
    : { status: 'loading' }

  return { result, retry: () => setAttempt((previous) => previous + 1) }
}
