// COM04 — Accès à la newsletter. C'est le SEUL fichier de la fonctionnalité qui parle à Supabase.
// La liste des adresses n'est jamais lue ici : le site appelle uniquement des fonctions serveur
// (migration 20261217110000_com04_newsletter.sql).
import { getSupabaseClient } from '../../../lib/supabase'

/** Adresse de la page ouverte par le lien « Se désinscrire » de chaque e-mail : ?token=… */
export const NEWSLETTER_UNSUBSCRIBE_PATH = '/newsletter/desinscription'

// Même règle que la base de données : texte@texte.texte, sans espace, 254 caractères maximum.
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Vérifie une adresse avant l'envoi (le serveur refait la même vérification). */
export function isValidEmail(email: string): boolean {
  const value = email.trim()
  return value.length >= 6 && value.length <= 254 && EMAIL_PATTERN.test(value)
}

async function requireClient() {
  const client = await getSupabaseClient()
  if (!client) throw new Error('La connexion au service est indisponible pour le moment.')
  return client
}

/**
 * Inscrit une adresse. Une adresse déjà inscrite ne crée pas de doublon :
 * le serveur répond de la même façon, pour ne pas révéler qui est dans la liste.
 */
export async function subscribeToNewsletter(email: string): Promise<void> {
  const client = await requireClient()
  const { error } = await client.rpc('newsletter_subscribe', { p_email: email.trim() })
  if (!error) return

  console.error('newsletter_subscribe :', error.message)
  if (error.code === '22023') throw new Error('Cette adresse e-mail n’est pas valide.')
  throw new Error('Inscription impossible pour le moment. Réessayez.')
}

/** Désinscription par le lien reçu par e-mail. Renvoie false si le lien n'est pas valide. */
export async function unsubscribeWithToken(token: string): Promise<boolean> {
  // Un jeton a toujours la forme d'un UUID : inutile d'interroger le serveur sinon.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return false

  const client = await requireClient()
  const { data, error } = await client.rpc('newsletter_unsubscribe', { p_token: token })
  if (error) {
    console.error('newsletter_unsubscribe :', error.message)
    throw new Error('La désinscription n’a pas pu être enregistrée. Veuillez réessayer.')
  }
  return data === true
}

/** Espace famille : le compte connecté est-il inscrit ? (adresse lue dans le compte, côté serveur) */
export async function getMyNewsletter(): Promise<boolean> {
  const client = await requireClient()
  const { data, error } = await client.rpc('get_my_newsletter')
  if (error) {
    console.error('get_my_newsletter :', error.message)
    throw new Error('Impossible de charger votre choix pour la newsletter.')
  }
  return data === true
}

/** Espace famille : inscrit ou désinscrit le compte connecté. */
export async function setMyNewsletter(subscribed: boolean): Promise<boolean> {
  const client = await requireClient()
  const { data, error } = await client.rpc('set_my_newsletter', { p_subscribed: subscribed })
  if (error) {
    console.error('set_my_newsletter :', error.message)
    throw new Error('Votre choix n’a pas pu être enregistré. Veuillez réessayer.')
  }
  return data === true
}
