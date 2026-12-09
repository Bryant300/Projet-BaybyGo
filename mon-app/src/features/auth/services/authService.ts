import type { AuthError, Session } from '@supabase/supabase-js'
import { getSupabaseClient } from '../../../lib/supabase'
// Types définis dans AuthModal.tsx (import de type uniquement : aucun code n'est importé).
import type { LoginValues, SignupResult, SignupValues } from '../AuthModal'
import type { AuthProfile } from '../useAuth'

/** Récupère le client Supabase partagé, ou lève une erreur lisible si .env n'est pas rempli. */
async function requireClient() {
  const client = await getSupabaseClient()
  if (!client) throw new Error('La connexion au service est indisponible pour le moment.')
  return client
}

/** Traduit les erreurs Supabase (en anglais) en messages compréhensibles pour le client. */
function toFriendlyError(error: AuthError): Error {
  switch (error.code) {
    case 'invalid_credentials':
      return new Error('E-mail ou mot de passe incorrect.')
    case 'email_not_confirmed':
      return new Error('Veuillez d’abord confirmer votre adresse e-mail (lien reçu par e-mail).')
    case 'user_already_exists':
    case 'email_exists':
      return new Error('Un compte existe déjà avec cette adresse e-mail.')
    case 'weak_password':
      return new Error('Ce mot de passe est trop faible. Choisissez-en un plus long ou plus varié.')
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return new Error('Trop de tentatives. Réessayez dans quelques minutes.')
    default:
      return new Error('Une erreur est survenue. Veuillez réessayer.')
  }
}

/** Connexion avec e-mail + mot de passe. Renvoie le profil (avec le rôle) pour choisir le bon espace. */
export async function signIn({ email, password }: LoginValues): Promise<AuthProfile> {
  const client = await requireClient()

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  })

  if (error) throw toFriendlyError(error)
  return getProfile(data.user.id)
}

/**
 * Création de compte.
 */
export async function signUp({ firstName, lastName, email, password }: SignupValues): Promise<SignupResult> {
  const client = await requireClient()
  const first_name = firstName.trim()
  const last_name = lastName.trim()

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { first_name, last_name },
      // Après le clic sur le lien de confirmation, l'utilisateur revient sur le site.
      emailRedirectTo: window.location.origin,
    },
  })

  if (error) throw toFriendlyError(error)

  // Pas de session = la confirmation par e-mail est activée dans Supabase.
  if (!data.session || !data.user) return 'confirmation'

  // Session ouverte : la policy « Update own profile » nous autorise à compléter notre profil.
  const { error: profileError } = await client
    .from('profiles')
    .update({ first_name, last_name })
    .eq('id', data.user.id)

  // Le compte est créé même si cette mise à jour échoue : on ne bloque pas l'utilisateur.
  if (profileError) console.warn('Profil non complété après inscription', profileError.message)

  return 'connecte'
}


export async function getProfile(userId: string): Promise<AuthProfile> {
  const client = await requireClient()

  const { data, error } = await client
    .from('profiles')
    .select('id, role, first_name')
    .eq('id', userId)
    .single()

  if (error || !data) throw new Error('Profil introuvable.')

  return {
    id: data.id,
    // Par sécurité, toute valeur inattendue est traitée comme une famille.
    role: data.role === 'admin' ? 'admin' : 'customer',
    firstName: data.first_name,
  }
}

/** AUTH01 — Déconnexion : ferme la session Supabase (aussi supprimée du navigateur). */
export async function signOut(): Promise<void> {
  const client = await getSupabaseClient()
  if (!client) return

  const { error } = await client.auth.signOut()
  if (error) throw toFriendlyError(error)
}


export async function watchSession(onChange: (session: Session | null) => void): Promise<() => void> {
  const client = await getSupabaseClient()
  if (!client) {
    onChange(null)
    return () => {}
  }

  const { data } = client.auth.onAuthStateChange((_event, session) => onChange(session))
  return () => data.subscription.unsubscribe()
}