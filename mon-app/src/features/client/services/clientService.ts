// CLIENT01 — Accès aux données de l'espace famille (Mon compte).
// Comme catalogueService.ts, c'est le SEUL fichier de la fonctionnalité qui parle à Supabase.
import { getSupabaseClient } from '../../../lib/supabase'

/** Statuts possibles d'une réservation (contrainte `reservations_status_check`). */
export type ReservationStatus = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled'

/** Libellé français de chaque statut (liste et page de détail). */
export const statusLabels: Record<ReservationStatus, string> = {
  pending: 'En attente',
  confirmed: 'Confirmée',
  in_progress: 'En cours',
  completed: 'Terminée',
  cancelled: 'Annulée',
}

/** Un article d'une réservation, avec uniquement des informations publiques du catalogue. */
export interface ReservationArticle {
  productName: string
  productSlug: string
  imageUrl: string | null
  imageAlt: string | null
}

/** Un article regroupé : plusieurs exemplaires identiques comptent pour une seule ligne. */
export interface GroupedArticle<Article extends ReservationArticle> {
  article: Article
  quantity: number
}

/**
 * Regroupe les exemplaires identiques d'une réservation (ex. deux poussettes YOYO² pour des jumeaux).
 * Identiques = même produit, et, s'ils sont connus, même prix par jour et même nombre de jours.
 * L'ordre d'origine est conservé.
 */
export function groupArticles<Article extends ReservationArticle & { unitPricePerDay?: number; rentalDays?: number }>(
  articles: Article[],
): GroupedArticle<Article>[] {
  const groups = new Map<string, GroupedArticle<Article>>()
  for (const article of articles) {
    const key = `${article.productSlug}|${article.unitPricePerDay ?? ''}|${article.rentalDays ?? ''}`
    const group = groups.get(key)
    if (group) group.quantity += 1
    else groups.set(key, { article, quantity: 1 })
  }
  return [...groups.values()]
}

/** Une réservation telle qu'affichée dans « Mes réservations ». */
export interface ClientReservation {
  id: string
  reference: string
  status: ReservationStatus
  pickupAt: Date
  returnAt: Date
  totalPrice: number
  articles: ReservationArticle[]
}

/** Ligne renvoyée par la fonction SQL `get_my_reservations()` (noms en snake_case). */
interface ReservationRow {
  id: string
  reference: string
  status: ReservationStatus
  pickup_at: string
  return_at: string
  total_price: number | string
  items: { product_name: string; product_slug: string; image_url: string | null; image_alt: string | null }[]
}

async function requireClient() {
  const client = await getSupabaseClient()
  if (!client) throw new Error('La connexion au service est indisponible pour le moment.')
  return client
}

/**
 * Réservations de la famille connectée, de la plus lointaine à la plus ancienne.
 * La fonction serveur lit l'identité dans le jeton de connexion : aucun identifiant n'est envoyé ici.
 */
export async function getMyReservations(): Promise<ClientReservation[]> {
  const client = await requireClient()
  const { data, error } = await client.rpc('get_my_reservations')

  if (error) throw new Error('Impossible de charger vos réservations. Veuillez réessayer.')

  return ((data ?? []) as ReservationRow[]).map((row) => ({
    id: row.id,
    reference: row.reference,
    status: row.status,
    pickupAt: new Date(row.pickup_at),
    returnAt: new Date(row.return_at),
    totalPrice: Number(row.total_price),
    articles: row.items.map((item) => ({
      productName: item.product_name,
      productSlug: item.product_slug,
      imageUrl: item.image_url?.trim() || null,
      imageAlt: item.image_alt,
    })),
  }))
}

/** Prénom et nom du compte connecté, pour « Bonjour, Camille Dupont ». */
export async function getMyName(userId: string): Promise<{ firstName: string | null; lastName: string | null }> {
  const client = await requireClient()
  const { data, error } = await client
    .from('profiles')
    .select('first_name, last_name')
    .eq('id', userId)
    .single()

  if (error || !data) return { firstName: null, lastName: null }
  return { firstName: data.first_name, lastName: data.last_name }
}

/* ------------------------------------------------------------------ */
/* Détail d'une réservation (page « Voir le détail »)                  */
/* ------------------------------------------------------------------ */

/** Un article loué, avec son prix. */
export interface ReservationDetailArticle extends ReservationArticle {
  unitPricePerDay: number
  rentalDays: number
  totalPrice: number
}

/** Tout ce qu'affiche la page de détail. */
export interface ReservationDetail {
  id: string
  reference: string
  status: ReservationStatus
  pickupAt: Date
  returnAt: Date
  subtotal: number
  discountAmount: number
  taxAmount: number
  pendingExtension: { newReturnAt: Date; additionalDays: number; additionalAmount: number } | null
  totalPrice: number
  articles: ReservationDetailArticle[]
  /** Dernier paiement de la location (null s'il n'y en a pas encore). */
  payment: { provider: string; status: string; amount: number } | null
  /** Caution (null s'il n'y en a pas). */
  deposit: { amount: number; status: 'pending' | 'held' | 'settled' | 'cancelled' } | null
}

/** Objet renvoyé par la fonction SQL `get_my_reservation(id)` (noms en snake_case). */
interface ReservationDetailRow {
  id: string
  reference: string
  status: ReservationStatus
  pickup_at: string
  return_at: string
  subtotal: number | string
  discount_amount: number | string
  tax_amount: number | string
  total_price: number | string
  items: {
    product_name: string
    product_slug: string
    image_url: string | null
    image_alt: string | null
    unit_price_per_day: number | string
    rental_days: number
    total_price: number | string
  }[]
  payment: { provider: string; status: string; amount: number | string } | null
  deposit: { amount: number | string; status: 'pending' | 'held' | 'settled' | 'cancelled' } | null
}

/**
 * Détail d'UNE réservation de la famille connectée.
 * Renvoie null si la réservation n'existe pas OU appartient à une autre famille
 * (la fonction serveur vérifie le propriétaire avec auth.uid()).
 */
export async function getMyReservation(reservationId: string): Promise<ReservationDetail | null> {
  const client = await requireClient()
  const { data, error } = await client.rpc('get_my_reservation', { p_reservation_id: reservationId })

  if (error) {
    // Détail technique pour les développeurs (console du navigateur), jamais affiché à la famille.
    console.error('get_my_reservation :', error.message)
    throw new Error('Impossible de charger cette réservation. Veuillez réessayer.')
  }
  if (!data) return null

  const row = data as ReservationDetailRow
  const { data: extension, error: extensionError } = await client
    .from('rental_extensions')
    .select('new_return_at,additional_days,additional_amount')
    .eq('reservation_id', row.id)
    .eq('status', 'pending')
    .maybeSingle()
  if (extensionError) throw new Error('Impossible de vérifier les demandes de prolongation. Veuillez réessayer.')

  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    pickupAt: new Date(row.pickup_at),
    returnAt: new Date(row.return_at),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    taxAmount: Number(row.tax_amount),
    pendingExtension: extension ? {
      newReturnAt: new Date(extension.new_return_at),
      additionalDays: extension.additional_days,
      additionalAmount: Number(extension.additional_amount),
    } : null,
    totalPrice: Number(row.total_price),
    articles: row.items.map((item) => ({
      productName: item.product_name,
      productSlug: item.product_slug,
      imageUrl: item.image_url?.trim() || null,
      imageAlt: item.image_alt,
      unitPricePerDay: Number(item.unit_price_per_day),
      rentalDays: item.rental_days,
      totalPrice: Number(item.total_price),
    })),
    payment: row.payment ? { ...row.payment, amount: Number(row.payment.amount) } : null,
    deposit: row.deposit ? { ...row.deposit, amount: Number(row.deposit.amount) } : null,
  }
}

/* ------------------------------------------------------------------ */
/* Informations personnelles (onglet « Informations personnelles »)    */
/* ------------------------------------------------------------------ */

/** Coordonnées modifiables par la famille (colonnes autorisées par les GRANT de `profiles`). */
export interface MyProfile {
  firstName: string
  lastName: string
  phone: string
}

/** Lit les coordonnées du compte connecté. La règle RLS « Read own profile » limite à son propre profil. */
export async function getMyProfile(userId: string): Promise<MyProfile> {
  const client = await requireClient()
  const { data, error } = await client
    .from('profiles')
    .select('first_name, last_name, phone')
    .eq('id', userId)
    .single()

  if (error || !data) {
    console.error('profiles (lecture) :', error?.message)
    throw new Error('Impossible de charger vos informations. Veuillez réessayer.')
  }
  return { firstName: data.first_name ?? '', lastName: data.last_name ?? '', phone: data.phone ?? '' }
}

/**
 * Enregistre prénom, nom et téléphone.
 * L'identifiant vient de la session (jamais du formulaire) et la règle RLS « Update own profile »
 * refuse de toute façon la modification du profil d'un autre compte (AUTH02).
 * Seules ces trois colonnes sont envoyées : le rôle ne peut pas être modifié ici.
 */
export async function updateMyProfile(userId: string, profile: MyProfile): Promise<void> {
  const client = await requireClient()
  const { error } = await client
    .from('profiles')
    .update({
      first_name: profile.firstName.trim(),
      last_name: profile.lastName.trim(),
      phone: profile.phone.trim() || null,
    })
    .eq('id', userId)

  if (error) {
    console.error('profiles (mise à jour) :', error.message)
    throw new Error('Impossible d’enregistrer vos informations. Veuillez réessayer.')
  }
}

/** Longueur minimale du mot de passe : même règle que l'inscription (AuthModal). */
export const PASSWORD_MIN_LENGTH = 8

/**
 * Vérifie la solidité d'un nouveau mot de passe (même règle que l'inscription, CNIL 2022 :
 * au moins 8 caractères et 3 types sur 4). Renvoie le message d'erreur, ou null si tout va bien.
 */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`
  }
  const types = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((regle) => regle.test(password)).length
  if (types < 3) return 'Utilisez au moins 3 types : minuscules, majuscules, chiffres, caractères spéciaux.'
  return null
}

/**
 * Change le mot de passe du compte connecté.
 * 1. On vérifie d'abord le mot de passe actuel (Supabase ne le demande pas) : quelqu'un qui trouve
 *    un ordinateur resté connecté ne peut donc pas changer le mot de passe.
 * 2. Puis on enregistre le nouveau mot de passe avec auth.updateUser.
 */
export async function changeMyPassword(email: string, currentPassword: string, newPassword: string): Promise<void> {
  const client = await requireClient()

  const check = await client.auth.signInWithPassword({ email, password: currentPassword })
  if (check.error) throw new Error('Le mot de passe actuel est incorrect.')

  const { error } = await client.auth.updateUser({ password: newPassword })
  if (!error) return

  console.error('auth.updateUser :', error.message)
  if (error.code === 'same_password') throw new Error('Le nouveau mot de passe doit être différent de l’actuel.')
  if (error.code === 'weak_password') throw new Error('Ce mot de passe est trop faible. Choisissez-en un plus varié.')
  throw new Error('Impossible de changer le mot de passe. Veuillez réessayer.')
}
