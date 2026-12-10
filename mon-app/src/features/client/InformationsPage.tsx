// CLIENT — Page « Informations personnelles » de l'espace famille : /compte/informations
//
// Contenu :
//   1. visiteur non connecté → invitation à se connecter ;
//   2. « Bonjour, Prénom Nom » + onglets de l'espace famille (ClientNav) ;
//   3. « Mes coordonnées » : prénom, nom, téléphone (table profiles) ;
//   4. « Connexion et sécurité » : e-mail affiché + changement du mot de passe ;
//   5. « Newsletter » : emplacement préparé, branché par le ticket COM04.
// Les données passent par services/clientService.ts (seul fichier qui parle à Supabase).
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { publicPaths } from '../../components/layout/publicNavigation'
import { useAuth } from '../auth/useAuth'
import ClientNav from './ClientNav'
import { changeMyPassword, getMyProfile, passwordProblem, updateMyProfile, type MyProfile } from './services/clientService'
// Styles communs de l'espace famille (page, salutation, onglets, messages), puis ceux de cette page.
import './MesReservationsPage.css'
import './InformationsPage.css'

/** Résultat du chargement, mémorisé avec le compte concerné. */
interface LoadResult {
  userId: string
  profile: MyProfile
  error: string
}

/** Message affiché sous un formulaire après l'envoi. */
interface Feedback {
  type: 'success' | 'error'
  text: string
}

// Téléphone : chiffres, espaces, +, points, tirets, parenthèses (ex. « +32 470 12 34 56 »).
const PHONE_PATTERN = /^\+?[\d\s().-]{8,20}$/

const emptyPasswords = { current: '', next: '', confirm: '' }

export default function InformationsPage() {
  const { session, loading: sessionLoading } = useAuth()
  const userId = session?.user.id
  // Prénom et nom saisis à l'inscription (métadonnées) : utilisés si le profil est encore vide,
  // ce qui arrive quand la confirmation par e-mail est activée.
  const metadata = (session?.user.user_metadata ?? {}) as { first_name?: string; last_name?: string }
  const metaFirstName = metadata.first_name ?? ''
  const metaLastName = metadata.last_name ?? ''

  const [result, setResult] = useState<LoadResult | null>(null)
  // Valeurs en cours de saisie dans « Mes coordonnées ».
  const [form, setForm] = useState<MyProfile>({ firstName: '', lastName: '', phone: '' })
  const [profileErrors, setProfileErrors] = useState<Partial<Record<keyof MyProfile, string>>>({})
  const [profileFeedback, setProfileFeedback] = useState<Feedback | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  // Formulaire « Changer le mot de passe ».
  const [passwords, setPasswords] = useState(emptyPasswords)
  const [passwordErrors, setPasswordErrors] = useState<Partial<Record<keyof typeof emptyPasswords, string>>>({})
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback | null>(null)
  const [savingPassword, setSavingPassword] = useState(false)

  // Chargement du profil dès que l'on sait qui est connecté.
  useEffect(() => {
    if (!userId) return
    let cancelled = false

    getMyProfile(userId)
      .then((profile) => {
        if (cancelled) return
        const filled = {
          firstName: profile.firstName || metaFirstName,
          lastName: profile.lastName || metaLastName,
          phone: profile.phone,
        }
        setResult({ userId, profile: filled, error: '' })
        setForm(filled)
      })
      .catch((loadError) => {
        if (cancelled) return
        const error = loadError instanceof Error ? loadError.message : 'Une erreur est survenue.'
        setResult({ userId, profile: { firstName: '', lastName: '', phone: '' }, error })
      })

    return () => {
      cancelled = true
    }
  }, [userId, metaFirstName, metaLastName])

  // 1. Session en cours de vérification
  if (sessionLoading) {
    return <div className="client-page"><p className="client-page__state" role="status">Chargement…</p></div>
  }

  // 1. Visiteur non connecté
  if (!session || !userId) {
    return (
      <div className="client-page">
        <div className="client-page__guest">
          <h1>Mon compte</h1>
          <p>Connectez-vous pour modifier vos informations. Cliquez sur l’icône compte en haut de la page.</p>
          <Link className="client-page__button" to={publicPaths.catalogue}>Découvrir le catalogue</Link>
        </div>
      </div>
    )
  }

  const current = result && result.userId === userId ? result : null
  const fullName = current ? [current.profile.firstName, current.profile.lastName].filter(Boolean).join(' ') : ''

  /** 3. Vérifie puis enregistre prénom, nom et téléphone. */
  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId) return
    setProfileFeedback(null)

    const errors: typeof profileErrors = {}
    if (!form.firstName.trim()) errors.firstName = 'Veuillez saisir votre prénom.'
    if (!form.lastName.trim()) errors.lastName = 'Veuillez saisir votre nom.'
    if (form.phone.trim() && !PHONE_PATTERN.test(form.phone.trim())) {
      errors.phone = 'Numéro invalide. Exemple : +32 470 12 34 56'
    }
    setProfileErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSavingProfile(true)
    try {
      await updateMyProfile(userId, form)
      // La salutation « Bonjour, … » utilise désormais les nouvelles valeurs.
      setResult({ userId, profile: { ...form }, error: '' })
      setProfileFeedback({ type: 'success', text: 'Vos informations ont été enregistrées.' })
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : 'Une erreur est survenue.'
      setProfileFeedback({ type: 'error', text })
    } finally {
      setSavingProfile(false)
    }
  }

  /** 4. Vérifie puis change le mot de passe. */
  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = session?.user.email
    if (!email) return
    setPasswordFeedback(null)

    const errors: typeof passwordErrors = {}
    if (!passwords.current) errors.current = 'Veuillez saisir votre mot de passe actuel.'
    const problem = passwordProblem(passwords.next)
    if (problem) errors.next = problem
    if (!passwords.confirm) errors.confirm = 'Veuillez confirmer le nouveau mot de passe.'
    else if (passwords.confirm !== passwords.next) errors.confirm = 'Les deux mots de passe ne sont pas identiques.'
    setPasswordErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSavingPassword(true)
    try {
      await changeMyPassword(email, passwords.current, passwords.next)
      setPasswords(emptyPasswords)
      setPasswordFeedback({ type: 'success', text: 'Votre mot de passe a été modifié.' })
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : 'Une erreur est survenue.'
      setPasswordFeedback({ type: 'error', text })
    } finally {
      setSavingPassword(false)
    }
  }

  /** Un champ avec son libellé et son éventuel message d'erreur (accessible : aria-describedby). */
  function renderField(
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: { type?: string; autoComplete?: string; placeholder?: string; error?: string; hint?: string } = {},
  ) {
    const describedBy = [options.hint && `${id}-hint`, options.error && `${id}-error`].filter(Boolean).join(' ')
    return (
      <div className="info-field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type={options.type ?? 'text'}
          value={value}
          autoComplete={options.autoComplete}
          placeholder={options.placeholder}
          aria-invalid={options.error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {options.hint && <span id={`${id}-hint`} className="info-field__hint">{options.hint}</span>}
        {options.error && <span id={`${id}-error`} className="info-field__error">{options.error}</span>}
      </div>
    )
  }

  return (
    <div className="client-page">
      {/* 2. Salutation */}
      <header className="client-page__header">
        <h1>Bonjour{fullName ? `, ${fullName}` : ''}</h1>
        <p>Gérez vos coordonnées, votre mot de passe et vos préférences.</p>
      </header>

      <ClientNav />

      {!current && <p className="client-page__state" role="status">Chargement de vos informations…</p>}
      {current?.error && <p className="client-page__error" role="alert">{current.error}</p>}

      {current && !current.error && (
        <div className="info-page">
          {/* 3. Mes coordonnées */}
          <form className="info-card" onSubmit={handleProfileSubmit} noValidate>
            <div className="info-card__head">
              <h2>Mes coordonnées</h2>
              <p>Ces informations servent à préparer vos réservations.</p>
            </div>
            <div className="info-card__row">
              {renderField('info-first-name', 'Prénom', form.firstName,
                (firstName) => setForm({ ...form, firstName }),
                { autoComplete: 'given-name', error: profileErrors.firstName })}
              {renderField('info-last-name', 'Nom', form.lastName,
                (lastName) => setForm({ ...form, lastName }),
                { autoComplete: 'family-name', error: profileErrors.lastName })}
            </div>
            <div className="info-card__narrow">
              {renderField('info-phone', 'Téléphone (facultatif)', form.phone,
                (phone) => setForm({ ...form, phone }),
                {
                  type: 'tel',
                  autoComplete: 'tel',
                  placeholder: '+32 470 12 34 56',
                  hint: 'Utilisé uniquement pour vous joindre au sujet de vos réservations.',
                  error: profileErrors.phone,
                })}
            </div>
            <div className="info-card__actions">
              <button className="info-button" type="submit" disabled={savingProfile}>
                {savingProfile ? 'Enregistrement…' : 'Enregistrer'}
              </button>
              {profileFeedback && (
                <p className={`info-feedback info-feedback--${profileFeedback.type}`} role="status">
                  {profileFeedback.text}
                </p>
              )}
            </div>
          </form>

          {/* 4. Connexion et sécurité */}
          <form className="info-card" onSubmit={handlePasswordSubmit} noValidate>
            <div className="info-card__head">
              <h2>Connexion et sécurité</h2>
              <p>Adresse e-mail de connexion : <strong>{session.user.email}</strong></p>
            </div>
            <div className="info-card__narrow">
              {renderField('info-current-password', 'Mot de passe actuel', passwords.current,
                (value) => setPasswords({ ...passwords, current: value }),
                { type: 'password', autoComplete: 'current-password', error: passwordErrors.current })}
            </div>
            <div className="info-card__row">
              {renderField('info-new-password', 'Nouveau mot de passe', passwords.next,
                (value) => setPasswords({ ...passwords, next: value }),
                {
                  type: 'password',
                  autoComplete: 'new-password',
                  placeholder: 'Ex. : Poussette2026',
                  hint: 'Au moins 8 caractères et 3 types : minuscules, majuscules, chiffres, caractères spéciaux.',
                  error: passwordErrors.next,
                })}
              {renderField('info-confirm-password', 'Confirmer le mot de passe', passwords.confirm,
                (value) => setPasswords({ ...passwords, confirm: value }),
                {
                  type: 'password',
                  autoComplete: 'new-password',
                  placeholder: 'Répétez le mot de passe',
                  error: passwordErrors.confirm,
                })}
            </div>
            <div className="info-card__actions">
              <button className="info-button info-button--outline" type="submit" disabled={savingPassword}>
                {savingPassword ? 'Modification…' : 'Changer le mot de passe'}
              </button>
              {passwordFeedback && (
                <p className={`info-feedback info-feedback--${passwordFeedback.type}`} role="status">
                  {passwordFeedback.text}
                </p>
              )}
            </div>
          </form>

          {/* 5. Newsletter — emplacement préparé pour COM04 :
                 le ticket COM04 remplacera ce bloc par un interrupteur relié à la table des abonnés
                 (inscription / désinscription du compte connecté). */}
          <section className="info-card info-card--inline" aria-labelledby="info-newsletter">
            <div className="info-card__head">
              <h2 id="info-newsletter">Newsletter</h2>
              <p>Nouveautés du catalogue et offres de Baby GO. Vous pourrez bientôt vous inscrire ou vous désinscrire ici.</p>
            </div>
            <span className="info-badge">Bientôt disponible</span>
          </section>
        </div>
      )}
    </div>
  )
}
