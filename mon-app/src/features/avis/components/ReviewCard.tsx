import type { Review } from '../types/review.types'
import RatingStars from './RatingStars'

const reviewDate = new Intl.DateTimeFormat('fr-BE', {
  dateStyle: 'long',
  timeZone: 'Europe/Brussels',
})

export default function ReviewCard({ review, home = false }: { review: Review; home?: boolean }) {
  return (
    <figure className={home ? 'home-card home-testimonial review-card--home' : 'review-card'}>
      <RatingStars rating={review.rating} />
      <blockquote><p>{review.comment}</p></blockquote>
      <figcaption className={home ? 'home-testimonial__author' : 'review-card__meta'}>
        <time dateTime={review.created_at}>{reviewDate.format(new Date(review.created_at))}</time>
      </figcaption>
    </figure>
  )
}
