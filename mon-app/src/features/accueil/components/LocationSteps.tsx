import validation from '../../../assets/icons/accueil-etape-validation.svg'
import agency from '../../../assets/icons/accueil-etape-agence.svg'
import support from '../../../assets/icons/accueil-etape-assistance.svg'
import exchange from '../../../assets/icons/accueil-etape-echange.svg'

const steps = [
  {
    title: 'Réservez en ligne',
    description: 'Choisissez votre équipement et vos dates. Vérifiez le montant de la location et les conditions de caution avant de confirmer.',
    detail: 'Disponibilité vérifiée',
    icon: validation,
  },
  {
    title: 'Retrait à l’agence',
    description: 'Passez à notre boutique d’Ixelles (Rue du Page) récupérer votre matériel testé, plié et prêt.',
    detail: 'Prêt à l’agence (Ixelles)',
    icon: agency,
  },
  {
    title: 'Profitez l’esprit léger',
    description: 'Retrouvez vos réservations dans votre espace famille pour consulter leurs détails et les modifications possibles.',
    detail: 'Suivi depuis votre compte',
    icon: support,
  },
  {
    title: 'Retour en agence',
    description: 'Rapportez le matériel et ses accessoires à l’agence à la date prévue. Signalez tout dommage à l’équipe.',
    detail: 'Contrôle du matériel',
    icon: exchange,
  },
]

export default function LocationSteps() {
  return (
    <section id="comment-ca-marche" className="home-steps" aria-labelledby="home-steps-title">
      <div className="home-container">
        <div className="home-section-intro home-section-intro--center">
          <p className="home-eyebrow">Simplicité bruxelloise</p>
          <h2 id="home-steps-title">La location en toute sérénité</h2>
          <p>Un service éco-conçu par des parents, pour des parents résidents ou de passage à Bruxelles.</p>
        </div>
        <ol className="home-steps__list" role="list">
          {steps.map(({ title, description, detail, icon }, index) => (
            <li className="home-card home-step" key={title}>
              <span className="home-step__number" aria-hidden="true">{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <p className="home-step__detail"><img src={icon} alt="" /> {detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
