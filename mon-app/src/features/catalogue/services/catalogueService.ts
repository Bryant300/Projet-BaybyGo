import { getSupabaseClient } from '../../../lib/supabase'
import type { CatalogueCategory, CatalogueImage, CatalogueProduct, ProductDetails } from '../types/catalogue.types'

interface CategoryRow {
  id: string
  name: string
  slug: string
  image_url: string | null
}

interface ImageRow {
  image_url: string
  alt_text: string | null
}

interface ProductRow {
  id: string
  category_id: string
  name: string
  slug: string
  brand: string | null
  short_description: string | null
  description: string | null
  min_age_months: number | null
  max_age_months: number | null
  price_per_day: number | string | null
  product_images: ImageRow[]
}

type DetailRow = Omit<ProductDetails, 'category' | 'images' | 'price_per_day'> & {
  price_per_day: number | string | null
  categories: { name: string }
  product_images: ImageRow[]
}

const pageSize = 100

function readPrice(value: ProductRow['price_per_day']) {
  if (value == null || String(value).trim() === '') return null
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0 ? amount : null
}

function mapImages(photos: ImageRow[], productName: string): CatalogueImage[] {
  return photos.flatMap((photo) => {
    const src = photo.image_url.trim()
    return src ? [{ src, alt: photo.alt_text?.trim() || productName }] : []
  })
}

async function readPages<Row>(fetchPage: (offset: number, end: number) => PromiseLike<{
  data: Row[] | null
  error: unknown
  count: number | null
}>): Promise<Row[]> {
  const rows: Row[] = []

  while (true) {
    const { data, error, count } = await fetchPage(rows.length, rows.length + pageSize - 1)
    if (error || !data) throw new Error('Lecture du catalogue impossible')

    rows.push(...data)
    if (data.length === 0 || (count !== null && rows.length >= count)) return rows
  }
}

export async function fetchCatalogue(signal: AbortSignal): Promise<CatalogueCategory[]> {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Configuration Supabase indisponible')
  signal.throwIfAborted()

  const [categories, products] = await Promise.all([
    readPages<CategoryRow>((offset, end) => client
      .from('categories')
      .select('id,name,slug,image_url', { count: 'exact' })
      .eq('is_active', true)
      .order('name')
      .order('id')
      .range(offset, end)
      .abortSignal(signal)
      .overrideTypes<CategoryRow[], { merge: false }>()),
    readPages<ProductRow>((offset, end) => client
      .from('products')
      .select(
        'id,category_id,name,slug,brand,short_description,description,min_age_months,max_age_months,price_per_day,' +
        'categories!inner(),product_images(image_url,alt_text)',
        { count: 'exact' },
      )
      .eq('is_active', true)
      .eq('categories.is_active', true)
      .order('name')
      .order('id')
      .order('is_primary', { referencedTable: 'product_images', ascending: false })
      .order('sort_order', { referencedTable: 'product_images' })
      .order('id', { referencedTable: 'product_images' })
      .range(offset, end)
      .abortSignal(signal)
      .overrideTypes<ProductRow[], { merge: false }>()),
  ])

  const groups = new Map<string, CatalogueCategory>()
  for (const category of categories) {
    groups.set(category.id, { id: category.id, name: category.name, slug: category.slug, imageUrl: category.image_url, products: [] })
  }

  for (const row of products) {
    const product: CatalogueProduct = {
      id: row.id,
      categoryId: row.category_id,
      name: row.name,
      slug: row.slug,
      brand: row.brand,
      shortDescription: row.short_description,
      description: row.description,
      minAgeMonths: row.min_age_months,
      maxAgeMonths: row.max_age_months,
      pricePerDay: readPrice(row.price_per_day),
      image: mapImages(row.product_images, row.name)[0] ?? null,
    }
    groups.get(row.category_id)?.products.push(product)
  }

  return [...groups.values()]
}

export async function fetchProductDetails(slug: string, signal: AbortSignal): Promise<ProductDetails | null> {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Configuration Supabase indisponible')
  signal.throwIfAborted()

  const { data, error } = await client
    .from('products')
    .select(
      'id,category_id,slug,name,brand,short_description,description,dimensions,min_age_months,max_age_months,price_per_day,' +
      'min_weight_kg,max_weight_kg,safety_standards,manual_url,accessories,specifications,' +
      'categories!inner(name),product_images(image_url,alt_text)',
    )
    .eq('slug', slug)
    .eq('is_active', true)
    .eq('categories.is_active', true)
    .order('is_primary', { referencedTable: 'product_images', ascending: false })
    .order('sort_order', { referencedTable: 'product_images' })
    .order('id', { referencedTable: 'product_images' })
    .abortSignal(signal)
    .maybeSingle()
    .overrideTypes<DetailRow, { merge: false }>()

  if (error) throw new Error('Lecture du produit impossible')
  if (!data) return null

  const { categories, product_images, ...product } = data
  return {
    ...product,
    price_per_day: readPrice(product.price_per_day),
    category: categories,
    images: mapImages(product_images, product.name),
  }
}

interface AvailabilityRow {
  product_id: string
  available_stock: number | string
}

export async function fetchProductAvailability(startAt: string, endAt: string, signal: AbortSignal) {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Configuration Supabase indisponible')
  signal.throwIfAborted()

  // Point de raccordement RESA03 : le calcul des unités disponibles reste dans Supabase.
  const rows = await readPages<AvailabilityRow>(async (offset, end) => {
    const response = await client
      .rpc('get_product_availability', { p_start_at: startAt, p_end_at: endAt }, { get: true, count: 'exact' })
      .order('product_id')
      .range(offset, end)
      .abortSignal(signal)

    return { ...response, data: Array.isArray(response.data) ? response.data : null }
  })

  return new Map(rows.map((row) => [row.product_id, Number(row.available_stock)]))
}
