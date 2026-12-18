import { useState, type FormEvent } from 'react'
import { getSupabaseClient } from '../../../lib/supabase'
import { shopContact } from '../../../components/layout/shopContact'
import './InformationPage.css'
import './ContactPage.css'

export default function ContactPage() {
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState('')

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    if (Object.values(body).some(value => !String(value).trim())) {
      setFeedback('Merci de remplir tous les champs.')
      return
    }
    setSending(true)
    setFeedback('')
    try {
      const client = await getSupabaseClient()
      if (!client) throw new Error('Supabase indisponible')
      const { data, error } = await client.functions.invoke('contact', { body })
      if (error || data?.ok !== true) {
        const status = error?.context?.status
        if (status === 400) return setFeedback('Vérifiez votre adresse e-mail et les champs du formulaire.')
        if (status === 413) return setFeedback('Votre message est trop long. Merci de le raccourcir.')
        if (status === 409) return setFeedback('Ce message a déjà fait l’objet d’une tentative d’envoi. Contactez-nous directement en cas de doute.')
        if (status === 429) return setFeedback('Trop de demandes. Réessayez plus tard ou contactez-nous directement.')
        throw new Error('Envoi non confirmé')
      }
      form.reset()
      setFeedback('Merci ! Votre message a été accepté pour envoi à la boutique.')
    } catch {
      setFeedback(`Envoi non confirmé. Vous pouvez nous écrire directement à ${shopContact.email}.`)
    } finally {
      setSending(false)
    }
  }

  return (
    <article className="information-page contact-page">
      <h1>Contactez-nous</h1>
      <p>
        Une question sur nos articles ou votre réservation ?
        Notre équipe est là pour vous aider.
      </p>
      <div className="contact-columns">
        <section>
          <h2>Boutique &amp; atelier</h2>
          <p>{shopContact.address}</p>
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shopContact.address)}`}>
            Voir sur Google Maps
          </a>
          <h3>Horaires</h3>
          <p>{shopContact.hours}</p>
          <h3>Téléphone</h3>
          <a href={shopContact.tel}>{shopContact.phone}</a>
          <h3>E-mail</h3>
          <a href={`mailto:${shopContact.email}`}>{shopContact.email}</a>
        </section>
        <section>
          <h2>Écrivez-nous</h2>
          <form onSubmit={sendMessage} onChange={() => setFeedback('')} aria-busy={sending}>
            <label>Prénom et nom
              <input readOnly={sending} name="name" autoComplete="name" required maxLength={100} pattern=".*\S.*" />
            </label>
            <label>Adresse e-mail
              <input readOnly={sending} name="email" type="email" autoComplete="email" required maxLength={254} />
            </label>
            <label>Sujet
              <input readOnly={sending} name="subject" required maxLength={100} pattern=".*\S.*" />
            </label>
            <label>Message
              <textarea readOnly={sending} name="message" rows={5} required maxLength={1000} />
            </label>
            <p role="status">{feedback || 'Tous les champs sont obligatoires.'}</p>
            <button type="submit" disabled={sending}>{sending ? 'Envoi en cours…' : 'Envoyer'}</button>
          </form>
        </section>
      </div>
    </article>
  )
}
