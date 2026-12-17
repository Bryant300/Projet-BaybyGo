import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import './InformationPage.css'

export default function RentalGuidePage() {
  return (
    <article className="information-page">
      <h1>Comment louer chez Baby GO ?</h1>
      <section>
        <h2>Choisir le matériel et les dates</h2>
        <p>Dans le <Link to={publicPaths.catalogue}>catalogue</Link>, précisez les dates et heures de retrait et de retour, en heure belge. Ouvrez la fiche de votre équipement pour vérifier ses caractéristiques, son tarif et sa disponibilité.</p>
      </section>
      <section>
        <h2>Confirmer la réservation</h2>
        <p>Connectez-vous, vérifiez le montant et les conditions de caution, puis confirmez votre réservation. La caution annuelle de 300 € couvre la perte ou la détérioration du matériel.</p>
      </section>
      <section>
        <h2>Retirer le matériel à Ixelles</h2>
        <p>Présentez-vous à l’<a href="#contact">agence</a> à l’heure prévue avec le numéro disponible dans <Link to={publicPaths.compte}>Mes réservations</Link>. Vérifiez l’état du matériel et ses accessoires avec l’équipe.</p>
      </section>
      <section>
        <h2>Rapporter l’équipement</h2>
        <p>À la date et à l’heure de retour, rapportez le matériel et tous ses accessoires à la même adresse. Signalez tout incident. Si vous prévoyez un retard, prévenez l’agence dès que possible.</p>
      </section>
      <Link to={publicPaths.securite}>Nettoyage et contrôle des équipements</Link>
    </article>
  )
}
