import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import photo from '../../../assets/images/accueil-hero.png'
import check from '../../../assets/icons/accueil-coche.svg'
import toys from '../../../assets/icons/accueil-jouets.svg'
import calendar from '../../../assets/icons/accueil-calendrier.svg'
import search from '../../../assets/icons/accueil-recherche-accueil.svg'

const assurances = ['Grandes marques certifiées i-Size', 'Caution par simple empreinte CB']
const dateLabels = ['Date de retrait', 'Date de retour']

export default function HeroSection() {
  return (
    <section className="home-hero" aria-labelledby="home-title">
      <div className="home-container">
        <div className="home-hero__intro">
          <div className="home-hero__visual">
            <img
              className="home-hero__photo"
              src={photo}
              alt="Bébé souriant installé dans une poussette vert sauge dans un salon lumineux"
              width="512"
              height="279"
              fetchPriority="high"
            />
          </div>
          <div className="home-hero__copy">
            <h1 id="home-title">
              <span className="home-hero__title-line">
                <span>Arrêtez</span>{' '}<span>d’</span><span>acheter</span>,
              </span>{' '}
              <span className="home-hero__title-line">
                <span>commencez</span>{' '}<span>à</span>{' '}<span>louer</span>.
              </span>
            </h1>
            <p>
              Offrez le meilleur du matériel bébé sans encombrer votre intérieur ni vider votre portefeuille.
              Matériel haut de gamme vérifié et désinfecté à la vapeur hospitalière, prêt à retirer au Châtelain à Bruxelles.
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
        <div className="home-hero__dates">
          <dl>
            {dateLabels.map((label) => (
              <div key={label} className="home-hero__date">
                <img src={calendar} alt="" />
                <div>
                  <dt>{label}</dt>
                  <dd>À définir</dd>
                </div>
              </div>
            ))}
          </dl>
          <Link className="home-button" to={publicPaths.catalogue}>
            <img src={search} alt="" /> Rechercher le matériel
          </Link>
        </div>
      </div>
    </section>
  )
}
