import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import chevron from '../../../assets/icons/accueil-chevron-faq.svg'
import arrow from '../../../assets/icons/accueil-fleche-faq.svg'
import { faqData } from '../../informations/data/faqData'

const questions = faqData.filter(({ id }) => ['retrait', 'hygiene', 'retard', 'caution'].includes(id))

export default function HomeFaq() {
  return (
    <section id="faq" className="home-faq" aria-labelledby="home-faq-title">
      <div className="home-container">
        <div className="home-section-intro home-section-intro--center">
          <p className="home-eyebrow">Réponses directes</p>
          <h2 id="home-faq-title">Questions fréquentes</h2>
        </div>
        <div className="home-faq__questions">
          {questions.map(({ id, question, reponse }) => (
            <details key={id}>
              <summary>{question}<img src={chevron} alt="" /></summary>
              <p>{reponse}</p>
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
