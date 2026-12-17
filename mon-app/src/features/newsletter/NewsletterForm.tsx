// COM04 — Formulaire d'inscription à la newsletter, affiché dans le pied de page
// (injecté par App.tsx dans l'emplacement `newsletter` de PublicLayout / Footer).
import { useState, type FormEvent } from 'react'
import { isValidEmail, subscribeToNewsletter } from './services/newsletterService'
import './newsletter.css'

/** Message affiché sous le formulaire après l'envoi. */
interface Feedback {
  type: 'success' | 'error'
  text: string
}

export default function NewsletterForm() {
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)

    // 1. Vérification de l'adresse avant l'envoi
    if (!isValidEmail(email)) {
      setFeedback({ type: 'error', text: 'Adresse e-mail invalide. Exemple : nom@domaine.be' })
      return
    }

    // 2. Enregistrement (une adresse déjà inscrite reçoit la même réponse : pas de doublon)
    setSending(true)
    try {
      await subscribeToNewsletter(email)
      setFeedback({ type: 'success', text: 'Merci ! Votre adresse est inscrite à la newsletter.' })
      setEmail('')
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Une erreur est survenue.'
      setFeedback({ type: 'error', text })
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="newsletter-form" onSubmit={handleSubmit} noValidate>
      <div className="newsletter-form__field">
        <input
          type="email"
          name="email"
          autoComplete="email"
          aria-label="Votre adresse e-mail"
          aria-describedby="newsletter-explication newsletter-message"
          aria-invalid={feedback?.type === 'error' ? true : undefined}
          placeholder="votre.email@domaine.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button type="submit" disabled={sending}>
          {sending ? 'Envoi…' : 'S’inscrire'}
        </button>
      </div>

      {/* À quoi la personne s'inscrit (critère COM04). Après l'envoi, le message de résultat
          prend sa place : le pied de page garde la même hauteur (les jouets dessinés restent libres). */}
      {!feedback && (
        <p id="newsletter-explication" className="newsletter-form__note">
          Offres et nouveautés, 1 e-mail par mois maximum. Désinscription en un clic.
        </p>
      )}

      <p
        id="newsletter-message"
        className={feedback ? `newsletter-form__message newsletter-form__message--${feedback.type}` : 'newsletter-form__message'}
        role="status"
      >
        {feedback?.text}
      </p>
    </form>
  )
}
