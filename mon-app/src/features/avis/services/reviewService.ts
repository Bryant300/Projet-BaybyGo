import { getSupabaseClient } from '../../../lib/supabase'
import type { ProductReviewSummary, Review } from '../types/review.types'

export const reviewsPerPage = 5

export async function fetchPublishedReviews(
  signal: AbortSignal,
  { productId, page = 1 }: { productId?: string; page?: number } = {},
): Promise<Review[]> {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Configuration Supabase indisponible')
  signal.throwIfAborted()

  const params = productId ? { p_product_id: productId, p_page: page } : {}
  const { data, error } = await client.rpc('list_published_product_reviews', params, { get: true })
    .abortSignal(signal)
    .overrideTypes<Review[], { merge: false }>()

  if (error || !Array.isArray(data)) throw new Error('Lecture des avis impossible')
  return data
}

export async function fetchProductReviewSummary(productId: string, signal: AbortSignal): Promise<ProductReviewSummary> {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Configuration Supabase indisponible')
  signal.throwIfAborted()

  const { data, error } = await client.rpc('get_product_review_summary', { p_product_id: productId }, { get: true })
    .abortSignal(signal)
    .single()
    .overrideTypes<ProductReviewSummary, { merge: false }>()

  if (error || !data) throw new Error('Lecture de la note moyenne impossible')
  return data
}
