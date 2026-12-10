import { useId, useState } from 'react'
import illustration from '../../../assets/icons/accueil-mobile-bebe.svg'
import previous from '../../../assets/icons/accueil-precedent.svg'
import next from '../../../assets/icons/accueil-suivant.svg'
import { useReviewRequest } from '../hooks/useReviewRequest'
import { fetchPublishedReviews } from '../services/reviewService'
import ReviewCard from './ReviewCard'

export default function HomeTestimonials() {
  const headingId = useId()
  const listId = useId()
  const { result, retry } = useReviewRequest(fetchPublishedReviews)
  const [current, setCurrent] = useState(0)
  const reviews = result.status === 'loaded' ? result.data : []

  function move(direction: number) {
    setCurrent((index) => (index + direction + reviews.length) % reviews.length)
  }

  return (
    <section className="home-testimonials home-testimonials--dynamic" aria-labelledby={headingId}>
      <div className="home-container">
        <div className="home-section-intro home-section-intro--center">
          <img className="home-testimonials__illustration" src={illustration} alt="" />
          <p className="home-eyebrow">Avis clients</p>
          <h2 id={headingId}>Les avis des familles</h2>
        </div>
        {result.status === 'loading' && <p className="review-home-status" role="status">Chargement des témoignages…</p>}
        {result.status === 'error' && (
          <div className="review-home-status">
            <p role="alert">Impossible de charger les témoignages.</p>
            <button type="button" className="review-button" onClick={retry}>Réessayer</button>
          </div>
        )}
        {result.status === 'loaded' && (reviews.length > 0 ? (
          <ul className="home-testimonials__list" id={listId} role="list">
            {reviews.map((review, index) => (
              <li className={index === current ? 'home-testimonial--current' : undefined} key={review.id}>
                <ReviewCard review={review} home />
              </li>
            ))}
          </ul>
        ) : <p className="review-home-status">Aucun témoignage publié pour le moment.</p>)}
        {reviews.length > 1 && (
          <div className="home-testimonials__controls">
            <button type="button" aria-label="Témoignage précédent" aria-controls={listId} onClick={() => move(-1)}>
              <img src={previous} alt="" />
            </button>
            <p aria-live="polite" aria-atomic="true">{current + 1} / {reviews.length}</p>
            <button type="button" aria-label="Témoignage suivant" aria-controls={listId} onClick={() => move(1)}>
              <img src={next} alt="" />
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
