import type { AuthError } from '@supabase/supabase-js'
import { getSupabaseClient } from '../../../lib/supabase'
// Types définis dans AuthModal.tsx (import de type uniquement : aucun code n'est importé).
import type { LoginValues, SignupResult, SignupValues } from '../AuthModal'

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

/** Connexion avec e-mail + mot de passe. */
export async function signIn({ email, password }: LoginValues): Promise<void> {
  const client = await requireClient()

  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  })

  if (error) throw toFriendlyError(error)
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
