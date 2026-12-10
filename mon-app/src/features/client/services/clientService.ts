// CLIENT01 — Accès aux données de l'espace famille (Mon compte).
// Comme catalogueService.ts, c'est le SEUL fichier de la fonctionnalité qui parle à Supabase.
import { getSupabaseClient } from '../../../lib/supabase'

/** Statuts possibles d'une réservation (contrainte `reservations_status_check`). */
export type ReservationStatus = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled'

/** Un article d'une réservation, avec uniquement des informations publiques du catalogue. */
export interface ReservationArticle {
  productName: string
  productSlug: string
  imageUrl: string | null
  imageAlt: string | null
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
