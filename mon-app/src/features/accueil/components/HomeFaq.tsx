import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import chevron from '../../../assets/icons/accueil-chevron-faq.svg'
import arrow from '../../../assets/icons/accueil-fleche-faq.svg'

const questions = [
  {
    question: 'Pourquoi le retrait et retour se font-ils uniquement en agence ?',
    answer: 'Le retrait à la boutique d’Ixelles permet de récupérer un matériel contrôlé et prêt à l’emploi. Rapportez-le ensuite à la même adresse.',
  },
  {
    question: 'Comment garantissez-vous la propreté du matériel ?',
    answer: 'Le matériel est vérifié et désinfecté à la vapeur avant le retrait en agence.',
  },
  {
    question: 'Que se passe-t-il si le matériel est rendu avec un peu de retard ?',
    answer: 'Contactez l’agence dès que possible si vous pensez rendre le matériel après la date prévue. L’équipe pourra vous indiquer les possibilités de prolongation et les conditions applicables.',
  },
  {
    question: 'Une caution est-elle nécessaire lors du retrait ?',
    answer: 'La caution est prévue sous la forme d’une empreinte de carte bancaire. L’agence peut vous préciser les modalités pour le matériel choisi.',
  },
]

export default function HomeFaq() {
  return (
    <section id="faq" className="home-faq" aria-labelledby="home-faq-title">
      <div className="home-container">
        <div className="home-section-intro home-section-intro--center">
          <p className="home-eyebrow">Réponses directes</p>
          <h2 id="home-faq-title">Questions fréquentes</h2>
        </div>
        <div className="home-faq__questions">
          {questions.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}<img src={chevron} alt="" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
        <Link className="home-faq__more" to={publicPaths.faq}>
          Toutes les questions (FAQ) <img src={arrow} alt="" />
        </Link>
      </div>
    </section>
  )
}
