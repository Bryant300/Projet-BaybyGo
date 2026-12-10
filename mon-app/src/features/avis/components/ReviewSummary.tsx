import type { ProductReviewSummary } from '../types/review.types'
import RatingStars from './RatingStars'

const numberFormat = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 })

export default function ReviewSummary({ summary }: { summary: ProductReviewSummary }) {
  if (summary.review_count === 0 || summary.average_rating === null) return null

  const rating = Math.round(summary.average_rating * 10) / 10
  return (
    <div className="review-summary">
      <RatingStars rating={rating} decorative />
      <p><strong>{numberFormat.format(rating)} sur 5</strong> · {numberFormat.format(summary.review_count)} avis</p>
    </div>
  )
}
