import { useState } from 'react'
import illustration from '../../../assets/icons/accueil-mobile-bebe.svg'
import star from '../../../assets/icons/accueil-etoile-avis.svg'
import previous from '../../../assets/icons/accueil-precedent.svg'
import next from '../../../assets/icons/accueil-suivant.svg'

const testimonials = [
  {
    quote: 'Nous avons loué la YOYO pour un séjour d’une semaine chez la famille à Ixelles. La poussette sentait le frais, était sous housse stérile et le pliage nous a été expliqué avec une gentillesse rare.',
    author: 'Camille & Laurent',
    initials: 'CL',
    context: 'Uccle · Location 10 jours',
  },
  {
    quote: 'Membres du Club Petit Dragon depuis la naissance de notre fille en janvier. Nous avons pu échanger le berceau Next2Me contre la chaise haute Tripp Trapp en 15 minutes à l’atelier. Gain d’argent énorme et zéro carton dans la cave !',
  },
  {
    quote: 'Livraison vélo-cargo pile à l’heure à Schaerbeek. Le siège Cybex était comme neuf, fixé en 3 minutes grâce aux conseils du livreur. La sécurité de nos enfants n’a pas de prix, merci Petit Dragon !',
  },
]

export default function Testimonials() {
  const [current, setCurrent] = useState(0)

  function move(direction: number) {
    setCurrent((index) => (index + direction + testimonials.length) % testimonials.length)
  }

  return (
    <section className="home-testimonials" aria-labelledby="home-testimonials-title">
      <div className="home-container">
        <div className="home-section-intro home-section-intro--center">
          <img className="home-testimonials__illustration" src={illustration} alt="" />
          <p className="home-eyebrow">Exemples de témoignages de la maquette</p>
          <h2 id="home-testimonials-title">Approuvé par les familles à Bruxelles</h2>
        </div>
        <ul className="home-testimonials__list" id="home-testimonials-list" role="list">
          {testimonials.map(({ quote, author, initials, context }, index) => (
            <li className={index === current ? 'home-testimonial--current' : undefined} key={quote}>
              <figure className="home-card home-testimonial">
                <div className="home-testimonial__stars" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((number) => <img src={star} key={number} alt="" />)}
                </div>
                <blockquote><p>« {quote} »</p></blockquote>
                {author && (
                  <figcaption className="home-testimonial__author">
                    <span aria-hidden="true">{initials}</span>
                    <p><strong>{author}</strong><br />{context}</p>
                  </figcaption>
                )}
              </figure>
            </li>
          ))}
        </ul>
        <div className="home-testimonials__controls">
          <button type="button" aria-label="Témoignage précédent" aria-controls="home-testimonials-list" onClick={() => move(-1)}>
            <img src={previous} alt="" />
          </button>
          <p aria-live="polite" aria-atomic="true">{current + 1} / {testimonials.length}</p>
          <button type="button" aria-label="Témoignage suivant" aria-controls="home-testimonials-list" onClick={() => move(1)}>
            <img src={next} alt="" />
          </button>
        </div>
      </div>
    </section>
  )
}
