// COM04 — Carte « Newsletter » de la page Informations personnelles (espace famille).
// Un interrupteur inscrit ou désinscrit le compte connecté. L'adresse utilisée est celle du compte,
// lue côté serveur : le navigateur n'envoie que « oui » ou « non ».
// Les classes info-card… viennent de client/InformationsPage.css (page qui affiche cette carte).
import { useEffect, useState } from 'react'
import { getMyNewsletter, setMyNewsletter } from './services/newsletterService'
import './newsletter.css'

export default function NewsletterPreference() {
  // null = chargement en cours
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Lecture du choix actuel du compte
  useEffect(() => {
    let cancelled = false
    getMyNewsletter()
      .then((value) => {
        if (!cancelled) setSubscribed(value)
      })
      .catch((error) => {
        if (cancelled) return
        setSubscribed(false)
        setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Une erreur est survenue.' })
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleToggle() {
    if (subscribed === null) return
    const next = !subscribed
    setSaving(true)
    setMessage(null)
    try {
      setSubscribed(await setMyNewsletter(next))
      setMessage({
        type: 'success',
        text: next ? 'Vous êtes inscrit(e) à la newsletter.' : 'Vous êtes désinscrit(e) : vous ne recevrez plus la newsletter.',
      })
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Une erreur est survenue.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="info-card info-card--inline" aria-labelledby="info-newsletter">
      <div className="info-card__head">
        <h2 id="info-newsletter">Newsletter</h2>
        <p>Nouveautés du catalogue et offres de Baby GO, au maximum une fois par mois.</p>
        {message && (
          <p className={`info-feedback info-feedback--${message.type}`} role="status">{message.text}</p>
        )}
      </div>

      {/* Interrupteur accessible : un vrai bouton avec role="switch" et aria-checked */}
      <button
        type="button"
        role="switch"
        className="newsletter-switch"
        aria-checked={subscribed === true}
        aria-labelledby="info-newsletter"
        disabled={subscribed === null || saving}
        onClick={handleToggle}
      >
        <span className="newsletter-switch__track" aria-hidden="true">
          <span className="newsletter-switch__thumb" />
        </span>
        <span className="newsletter-switch__label">
          {subscribed === null ? 'Chargement…' : subscribed ? 'Inscrit(e)' : 'Non inscrit(e)'}
        </span>
      </button>
    </section>
  )
}
