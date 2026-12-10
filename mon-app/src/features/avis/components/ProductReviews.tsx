import { useCallback, useId, useRef, useState } from 'react'
import { useReviewRequest } from '../hooks/useReviewRequest'
import { fetchProductReviewSummary, fetchPublishedReviews, reviewsPerPage } from '../services/reviewService'
import ReviewCard from './ReviewCard'
import ReviewSummary from './ReviewSummary'

export default function ProductReviews({ productId }: { productId: string }) {
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [page, setPage] = useState(1)
  const loadSummary = useCallback((signal: AbortSignal) => fetchProductReviewSummary(productId, signal), [productId])
  const loadReviews = useCallback((signal: AbortSignal) => fetchPublishedReviews(signal, { productId, page }), [productId, page])
  const summary = useReviewRequest(loadSummary)
  const reviews = useReviewRequest(loadReviews)
  const pageCount = summary.result.status === 'loaded' ? Math.ceil(summary.result.data.review_count / reviewsPerPage) : 0
  const loading = summary.result.status === 'loading' || reviews.result.status === 'loading'

  function move(direction: number) {
    setPage((previous) => previous + direction)
    heading.current?.focus()
  }

  return (
    <section className="product-reviews" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1}>Avis clients</h2>
      {summary.result.status === 'loaded' && <ReviewSummary summary={summary.result.data} />}
      {loading && <p role="status">Chargement des avis…</p>}
      {summary.result.status === 'error' && (
        <div className="review-feedback">
          <p role="alert">La note moyenne est temporairement indisponible.</p>
          <button type="button" className="review-button" onClick={summary.retry}>Réessayer la note moyenne</button>
        </div>
      )}
      {reviews.result.status === 'error' && (
        <div className="review-feedback">
          <p role="alert">Impossible de charger les commentaires.</p>
          <button type="button" className="review-button" onClick={reviews.retry}>Réessayer les commentaires</button>
        </div>
      )}
      {reviews.result.status === 'loaded' && (reviews.result.data.length > 0 ? (
        <ul className="product-reviews__list" role="list">
          {reviews.result.data.map((review) => <li key={review.id}><ReviewCard review={review} /></li>)}
        </ul>
      ) : (
        <p>{page === 1 ? 'Aucun avis publié pour cet article.' : 'Aucun avis sur cette page.'}</p>
      ))}
      {pageCount > 1 && (
        <nav className="review-pagination" aria-label="Pagination des avis">
          <button type="button" className="review-button" disabled={page === 1} onClick={() => move(-1)}>
            Page précédente
          </button>
          <p role="status">Page {page} sur {pageCount}</p>
          <button type="button" className="review-button" disabled={page >= pageCount} onClick={() => move(1)}>
            Page suivante
          </button>
        </nav>
      )}
    </section>
  )
}
