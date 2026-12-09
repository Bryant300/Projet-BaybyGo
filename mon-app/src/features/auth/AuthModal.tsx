import { useEffect, useId, useState, useRef, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import logo from '../../assets/images/logo-header.svg'
import accountIcon from '../../assets/icons/compte.svg'
import mobileAccountIcon from '../../assets/icons/compte-mobile.svg'
import emailIcon from '../../assets/icons/email.svg'
import { signIn, signUp } from './services/authService'
import './AuthModal.css'
import { useNavigate } from 'react-router-dom'
import { spaceForRole, useAuth } from './useAuth'
import AccountMenu from './AccountMenu'

/* ------------------------------------------------------------------ */
/* 1. Types et validation                                              */
/* ------------------------------------------------------------------ */

/** Les deux onglets de la modale. */
type AuthTab = 'connexion' | 'inscription'

/** Données du formulaire « Se connecter ». */
export interface LoginValues {
  email: string
  password: string
}

/** Données du formulaire « Créer un compte ». */
export interface SignupValues {
  firstName: string
  lastName: string
  email: string
  password: string
  confirmPassword: string
}

/**
 * Résultat de l'inscription :
 * - 'connecte'     : Supabase a ouvert une session immédiatement ;
 * - 'confirmation' : Supabase attend que l'e-mail soit confirmé.
 */
export type SignupResult = 'connecte' | 'confirmation'

/** Message d'erreur par champ (absent = champ valide). `consent` = case RGPD de l'inscription. */
type FieldErrors = Partial<Record<keyof SignupValues | 'consent', string>>

/** Longueur minimale du mot de passe (« Minimum 8 caractères » sur la maquette). */
const PASSWORD_MIN_LENGTH = 8

const emptyValues: SignupValues = { firstName: '', lastName: '', email: '', password: '', confirmPassword: ''  }


/**
 * Vérifie le formulaire avant l'envoi (confort de l'utilisateur ; Supabase revalide côté serveur).
 * - connexion : e-mail + mot de passe ;
 * - inscription : prénom, nom, e-mail, mot de passe (8 car. min., 3 types sur 4 — CNIL),
 *   confirmation du mot de passe + consentement RGPD.
 */
function validate(values: SignupValues, tab: AuthTab, consent: boolean): FieldErrors {
  const errors: FieldErrors = {}
  const email = values.email.trim()

  if (tab === 'inscription') {
    if (!values.firstName.trim()) errors.firstName = 'Veuillez saisir votre prénom.'
    if (!values.lastName.trim()) errors.lastName = 'Veuillez saisir votre nom.'
  }

  if (!email) errors.email = 'Veuillez saisir votre adresse e-mail.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Cette adresse e-mail n’est pas valide.'

  if (tab === 'connexion' && !values.password) {
    errors.password = 'Veuillez saisir votre mot de passe.'
  }
  if (tab === 'inscription') {
    if (values.password.length < PASSWORD_MIN_LENGTH) {
      errors.password = `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`
    } else {
      // Recommandation CNIL 2022 (cas 2) : au moins 3 types de caractères sur 4
      // (minuscules, majuscules, chiffres, caractères spéciaux).
      const types = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/]
        .filter((regle) => regle.test(values.password)).length
      if (types < 3) {
        errors.password = 'Utilisez au moins 3 types : minuscules, majuscules, chiffres, caractères spéciaux.'
      }
    }
    // Confirmation : les deux mots de passe doivent être identiques.
    if (!values.confirmPassword) {
      errors.confirmPassword = 'Veuillez confirmer votre mot de passe.'
    } else if (values.confirmPassword !== values.password) {
      errors.confirmPassword = 'Les deux mots de passe ne sont pas identiques.'
    }
  }

  // RGPD : la création de compte est impossible sans consentement explicite.
  if (tab === 'inscription' && !consent) {
    errors.consent = 'Veuillez accepter la politique de confidentialité pour créer votre compte.'
  }

  return errors
}

const LockIcon = () => (
  <svg className="auth-field__icon" width="14" height="18" viewBox="0 0 14 18" fill="none" aria-hidden="true">
    <rect x="1" y="7.5" width="12" height="9.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3.8 7.5V5.2a3.2 3.2 0 0 1 6.4 0v2.3" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="7" cy="12.2" r="1.3" fill="currentColor" />
  </svg>
)

const EyeIcon = ({ crossed }: { crossed: boolean }) => (
  <svg width="18" height="14" viewBox="0 0 18 14" fill="none" aria-hidden="true">
    <path d="M1 7c1.8-3.2 4.6-5 8-5s6.2 1.8 8 5c-1.8 3.2-4.6 5-8 5S2.8 10.2 1 7Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="9" cy="7" r="2.4" stroke="currentColor" strokeWidth="1.6" />
    {crossed && <path d="M2 1l14 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
  </svg>
)

/* ------------------------------------------------------------------ */
/* Bouton du header et modale                                   */
/* ------------------------------------------------------------------ */

/**
 * Composant injecté dans le Header par App.tsx (prop `account`),
 * comme la recherche du catalogue (prop `search`).
 */
export default function AuthModal() {
  const dialog = useRef<HTMLDialogElement>(null)
  const baseId = useId()
  const navigate = useNavigate()
  const { session } = useAuth() // AUTH01 : session partagée (AuthProvider)

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<AuthTab>('connexion') 
  const [values, setValues] = useState<SignupValues>(emptyValues)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('') 
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [confirmationEmail, setConfirmationEmail] = useState('') 
  const [consent, setConsent] = useState(false) // case RGPD de l'inscription

  // Synchronise l'état `open` avec le <dialog> natif.
  // showModal() gère pour nous : fond assombri, touche Échap et focus bloqué dans la modale.
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  /** Remet le formulaire à zéro (à l'ouverture, au changement d'onglet). */
  function reset(nextTab: AuthTab) {
    setTab(nextTab)
    setValues(emptyValues)
    setErrors({})
    setFormError('')
    setShowPassword(false)
    setConfirmationEmail('')
    setConsent(false)
  }

  function openModal() {
    reset('connexion')
    setOpen(true)
  }

  /** Met à jour un champ et efface son ancienne erreur. */
  function update(field: keyof SignupValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  /** Flèches gauche/droite pour passer d'un onglet à l'autre (pattern ARIA « tabs »). */
  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next: AuthTab = tab === 'connexion' ? 'inscription' : 'connexion'
    reset(next)
    document.getElementById(`${baseId}-onglet-${next}`)?.focus()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    // 1. Validation locale : pas d'appel à Supabase si le formulaire est incomplet.
    const nextErrors = validate(values, tab, consent)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    // 2. Appel au service ; le bouton est désactivé pendant l'attente (pas de double envoi).
    setSubmitting(true)
    try {
        if (tab === 'connexion') {
        const profile = await signIn({ email: values.email, password: values.password })
        setOpen(false)
        navigate(spaceForRole(profile.role)) // admin → back-office, famille → Mon compte
      } else {
        const result = await signUp(values)
        if (result === 'confirmation') setConfirmationEmail(values.email.trim())
        else {
          setOpen(false)
          navigate(spaceForRole('customer')) // un nouveau compte est toujours une famille
        }
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Une erreur est survenue.')
    } finally {
      setSubmitting(false)
    }
  }

  /** Affiche un champ : libellé, icône éventuelle, saisie et message d'erreur relié au champ. */
  function renderField(field: keyof SignupValues, label: string, options: {
    type?: string
    placeholder: string
    autoComplete: string
    icon?: 'email' | 'lock'
    /** Élément affiché à droite du libellé (ex. « Mot de passe oublié ? »). */
    labelAction?: ReactNode
  }) {
    const id = `${baseId}-${field}`
    const error = errors[field]
    const isPassword = options.type === 'password'

    return (
      <div className="auth-field">
        <div className="auth-field__label-row">
          <label className="auth-field__label" htmlFor={id}>{label}</label>
          {options.labelAction}
        </div>
        <div className={`auth-field__control${options.icon ? ' auth-field__control--icon' : ''}${isPassword ? ' auth-field__control--password' : ''}`}>
          {options.icon === 'email' && <img className="auth-field__icon" src={emailIcon} alt="" />}
          {options.icon === 'lock' && <LockIcon />}
          <input
            id={id}
            type={isPassword && showPassword ? 'text' : options.type ?? 'text'}
            placeholder={options.placeholder}
            autoComplete={options.autoComplete}
            value={values[field]}
            onChange={(event) => update(field, event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-erreur` : undefined}
          />
          {/* Bouton « œil » : affiche ou masque le mot de passe */}
          {isPassword && (
            <button
              className="auth-field__toggle"
              type="button"
              aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
            >
              <EyeIcon crossed={showPassword} />
            </button>
          )}
        </div>
        {error && <p className="auth-field__error" id={`${id}-erreur`}>{error}</p>}
      </div>
    )
  }
  //  une personne connectée voit le menu compte (espace + déconnexion) au lieu de la modale.
  if (session) return <AccountMenu />
  const isLogin = tab === 'connexion'

  return (
    <>
      
      <button
        className="public-header__action auth-account-button"
        type="button"
        aria-label="Se connecter ou créer un compte"
        aria-haspopup="dialog"
        onClick={openModal}
      >
        <picture>
          <source media="(max-width: 1099px)" srcSet={mobileAccountIcon} />
          <img src={accountIcon} alt="" />
        </picture>
      </button>

      <dialog
        ref={dialog}
        className="auth-modal"
        aria-labelledby={`${baseId}-titre`}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false)
        }}
      >
        <div className="auth-modal__top">
          <img src={logo} alt="Baby GO" width="43" height="27" />
          <button className="auth-modal__close" type="button" aria-label="Fermer la fenêtre" onClick={() => setOpen(false)}>
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="auth-modal__body">
          <h2 className="auth-modal__sr-only" id={`${baseId}-titre`}>Options de compte</h2>
          <div className="auth-modal__tabs" role="tablist" aria-label="Options de compte" onKeyDown={handleTabKey}>
            {(['connexion', 'inscription'] as const).map((id) => (
              <button
                key={id}
                className="auth-modal__tab"
                type="button"
                role="tab"
                id={`${baseId}-onglet-${id}`}
                aria-controls={`${baseId}-panneau`}
                aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => reset(id)}
              >
                {id === 'connexion' ? 'Se connecter' : 'Créer un compte'}
              </button>
            ))}
          </div>

          <div className="auth-modal__panel" role="tabpanel" id={`${baseId}-panneau`} aria-labelledby={`${baseId}-onglet-${tab}`}>
            {confirmationEmail ? (
              <div className="auth-form__success" role="status">
                <p><strong>Votre compte est presque prêt !</strong></p>
                <p>Nous avons envoyé un lien de confirmation à <strong>{confirmationEmail}</strong>. Cliquez dessus puis connectez-vous.</p>
              </div>
            ) : (
              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {/* Prénom et Nom uniquement à l'inscription, côte à côte comme sur la maquette. */}
                {!isLogin && (
                  <div className="auth-form__row">
                    {renderField('firstName', 'Prénom', { placeholder: 'Camille', autoComplete: 'given-name' })}
                    {renderField('lastName', 'Nom', { placeholder: 'Dupont', autoComplete: 'family-name' })}
                  </div>
                )}
                {renderField('email', 'E-mail', {
                  type: 'email',
                  placeholder: 'camille.dupont@exemple.be',
                  autoComplete: 'email',
                  icon: 'email',
                })}

                {renderField('password', 'Mot de passe', {
                  type: 'password',
                  placeholder: isLogin ? '••••••••' : `Ex : Poussette2026`,
                  autoComplete: isLogin ? 'current-password' : 'new-password',
                  icon: 'lock',
                  labelAction: isLogin && (
                    <button className="auth-form__link" type="button">
                      Mot de passe oublié ?
                    </button>
                  ),
                })}

                {/* Deuxième saisie du mot de passe, uniquement à l'inscription. */}
                {!isLogin && renderField('confirmPassword', 'Confirmer le mot de passe', {
                  type: 'password',
                  placeholder: 'Saisissez à nouveau le mot de passe',
                  autoComplete: 'new-password',
                  icon: 'lock',
                })}

                {/* Case de consentement RGPD, obligatoire pour créer un compte. */}
                {!isLogin && (
                  <div className="auth-consent">
                    <label className="auth-consent__label">
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(event) => {
                          setConsent(event.target.checked)
                          setErrors((current) => ({ ...current, consent: undefined }))
                        }}
                        aria-invalid={errors.consent ? true : undefined}
                        aria-describedby={errors.consent ? `${baseId}-consent-erreur` : undefined}
                      />
                      <span>
                        J'accepte que mon nom d'utilisateur et mon email soient utilisés pour gérer mon compte,
                          {/* Lien vers la politique de confidentialité à ajouter plus tard. */}
                        conformément à la politique de confidentialité (RGPD).
                      </span>
                    </label>
                    {errors.consent && <p className="auth-field__error" id={`${baseId}-consent-erreur`}>{errors.consent}</p>}
                  </div>
                )}

                {formError && <p className="auth-form__error" role="alert">{formError}</p>}

                <button className="auth-form__submit" type="submit" disabled={submitting}>
                  {isLogin
                    ? (submitting ? 'Connexion…' : 'Se connecter')
                    : (submitting ? 'Création…' : 'Créer mon compte')}
                  <span aria-hidden="true">→</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </dialog>
    </>
  )
}