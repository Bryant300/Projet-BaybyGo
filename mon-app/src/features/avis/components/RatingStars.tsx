import star from '../../../assets/icons/accueil-etoile-avis.svg'
import '../reviews.css'

const ratingFormat = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 })

export default function RatingStars({ rating, decorative = false }: { rating: number; decorative?: boolean }) {
  return (
    <span
      className="review-stars"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `Note de ${ratingFormat.format(rating)} sur 5`}
    >
      {[0, 1, 2, 3, 4].map((index) => {
        const fill = Math.min(1, Math.max(0, rating - index)) * 100
        return (
          <span className="review-stars__star" key={index} aria-hidden="true">
            <img className="review-stars__empty" src={star} alt="" />
            <img className="review-stars__filled" src={star} alt="" style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }} />
          </span>
        )
      })}
    </span>
  )
}
