import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import './InformationPage.css'

export default function HygienePage() {
  return (
    <article className="information-page">
      <h1>Hygiène et sécurité</h1>
      <section>
        <h2>Au retour en agence</h2>
        <p>Rapportez le matériel avec ses accessoires. Signalez tout dommage ou problème de fonctionnement à l’équipe pour qu’elle puisse contrôler l’équipement.</p>
      </section>
      <section>
        <h2>Avant chaque location</h2>
        <p>L’agence nettoie et contrôle le matériel avant le retrait. Le nettoyage comprend une désinfection à la vapeur. Un exemplaire en cours de nettoyage ou de réparation reste indisponible.</p>
      </section>
      <section>
        <h2>Au moment du retrait</h2>
        <p>Vérifiez avec l’équipe que les accessoires sont présents. Consultez la notice du fabricant et les limites d’âge et de poids indiquées pour votre modèle.</p>
      </section>
      <section>
        <h2>En cas de doute pendant la location</h2>
        <p>Si l’équipement présente un défaut, cessez de l’utiliser et <a href="#contact">contactez l’agence</a> en précisant votre numéro de réservation.</p>
      </section>
      <Link to={publicPaths.faq}>Consulter les questions fréquentes</Link>
    </article>
  )
}
