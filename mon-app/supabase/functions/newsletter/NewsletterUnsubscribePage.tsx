// COM04 — Page ouverte par le lien « Se désinscrire » présent dans chaque e-mail :
// /newsletter/desinscription?token=<jeton secret>
//
// La désinscription demande un clic sur le bouton (et pas seulement l'ouverture du lien) :
// certains logiciels de messagerie ouvrent les liens tout seuls pour les analyser.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { unsubscribeWithToken } from './services/newsletterService'
import './newsletter.css'

type Step = 'confirm' | 'sending' | 'done' | 'invalid' | 'error'

export default function NewsletterUnsubscribePage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [step, setStep] = useState<Step>(token ? 'confirm' : 'invalid')
  const [error, setError] = useState('')

  async function handleConfirm() {
    setStep('sending')
    try {
      const ok = await unsubscribeWithToken(token)
      setStep(ok ? 'done' : 'invalid')
    } catch (unsubscribeError) {
      setError(unsubscribeError instanceof Error ? unsubscribeError.message : 'Une erreur est survenue.')
      setStep('error')
    }
  }

  return (
    <div className="newsletter-page">
      <div className="newsletter-page__card">
        <h1>Se désinscrire de la newsletter</h1>

        {(step === 'confirm' || step === 'sending') && (
          <>
            <p>Vous ne recevrez plus la newsletter de Baby GO (nouveautés et offres).</p>
            <button className="newsletter-page__button" type="button" onClick={handleConfirm} disabled={step === 'sending'}>
              {step === 'sending' ? 'Désinscription…' : 'Confirmer la désinscription'}
            </button>
          </>
        )}

        {step === 'done' && (
          <p className="newsletter-page__message newsletter-page__message--success" role="status">
            C’est fait : votre adresse ne recevra plus la newsletter. Vous pouvez vous réinscrire à tout moment en bas de page.
          </p>
        )}

        {step === 'invalid' && (
          <p className="newsletter-page__message newsletter-page__message--error" role="alert">
            Ce lien de désinscription n’est pas valide. Utilisez le lien présent dans le dernier e-mail reçu,
            ou gérez votre choix depuis « Informations personnelles » si vous avez un compte.
          </p>
        )}

        {step === 'error' && (
          <p className="newsletter-page__message newsletter-page__message--error" role="alert">{error}</p>
        )}

        <Link className="newsletter-page__back" to="/">Retour à l’accueil</Link>
      </div>
    </div>
  )
}
