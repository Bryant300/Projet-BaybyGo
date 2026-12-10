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
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    pickupAt: new Date(row.pickup_at),
    returnAt: new Date(row.return_at),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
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
