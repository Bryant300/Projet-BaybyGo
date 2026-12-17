import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { readRentalPeriod, toBrusselsInput } from '../../catalogue/rentalPeriod'
import { publicPaths } from '../../../components/layout/publicNavigation'
import photo from '../../../assets/images/accueil-hero-famille.webp'
import check from '../../../assets/icons/accueil-coche.svg'
import toys from '../../../assets/icons/accueil-jouets.svg'
import calendar from '../../../assets/icons/accueil-calendrier.svg'
import search from '../../../assets/icons/accueil-recherche-accueil.svg'

const assurances = ['Matériel vérifié en agence', 'Caution annuelle de 300 €']

interface HeroSectionProps {
  start: string
  end: string
  onStart: (value: string) => void
  onEnd: (value: string) => void
}

export default function HeroSection({ start, end, onStart, onEnd }: HeroSectionProps) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  // Le calendrier grise les dates passées ; la validation de readRentalPeriod reste la référence.
  const [now] = useState(() => toBrusselsInput(new Date()))

  function searchCatalogue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const period = readRentalPeriod(start, end)
    if (period.status === 'invalid') {
      setError(period.message)
      return
    }
    const dates = period.status === 'valid' ? new URLSearchParams({ retrait: start, retour: end }).toString() : ''
    navigate({ pathname: publicPaths.catalogue, search: dates })
  }

  return (
    <section className="home-hero" aria-labelledby="home-title">
      <div className="home-container">
        <div className="home-hero__intro">
          <div className="home-hero__visual">
            <img
              className="home-hero__photo"
              src={photo}
              alt="Bébé souriant installé dans une poussette vert sauge dans un salon lumineux"
              width="1100"
              height="823"
              fetchPriority="high"
            />
          </div>
          <div className="home-hero__copy">
            <h1 id="home-title">
              <span className="home-hero__title-line">
                <span className="home-hero__word--arretez">Arrêtez</span>{' '}
                <span className="home-hero__word--d">d</span>
                <span className="home-hero__word--apostrophe">’</span>
                <span className="home-hero__word--acheter">acheter</span>
                <span className="home-hero__word--virgule">,</span>
              </span>{' '}
              <span className="home-hero__title-line">
                <span className="home-hero__word--commencez">commencez</span>{' '}
                <span className="home-hero__word--a">à</span>{' '}
                <span className="home-hero__word--louer">louer</span>.
              </span>
            </h1>
            <p>
              Offrez le meilleur du matériel bébé sans encombrer votre intérieur ni vider votre portefeuille.
              Matériel haut de gamme vérifié et désinfecté à la vapeur, prêt à retirer au Châtelain à Bruxelles.
            </p>
            <div className="home-hero__assurance">
              <ul>
                {assurances.map((assurance) => (
                  <li key={assurance}>
                    <span><img src={check} alt="" /></span>{assurance}
                  </li>
                ))}
              </ul>
              <img src={toys} alt="" />
            </div>
          </div>
        </div>
        <form id="dates-location" className="home-hero__dates" onSubmit={searchCatalogue} noValidate>
          <div className="home-hero__fields">
            {[
              { label: 'Date de retrait', name: 'retrait', value: start, update: onStart, min: now },
              { label: 'Date de retour', name: 'retour', value: end, update: onEnd, min: start > now ? start : now },
            ].map(({ label, name, value, update, min }) => (
              <label key={name} className="home-hero__date">
                <img src={calendar} alt="" />
                <span>{label}</span>
                <input
                  type="datetime-local"
                  name={name}
                  value={value}
                  min={min}
                  aria-describedby={error ? 'dates-erreur' : 'dates-horaire'}
                  aria-invalid={Boolean(error)}
                  onChange={(event) => {
                    update(event.target.value)
                    setError('')
                  }}
                />
              </label>
            ))}
          </div>
          <button type="submit" className="home-button">
            <img src={search} alt="" /> Rechercher le matériel
          </button>
          <p id="dates-horaire">Heure de Belgique</p>
          {error && <p id="dates-erreur" role="alert">{error}</p>}
        </form>
      </div>
    </section>
  )
}
