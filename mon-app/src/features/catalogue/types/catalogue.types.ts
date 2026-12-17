export interface CatalogueImage {
  src: string
  alt: string
}

export interface CatalogueProduct {
  id: string
  categoryId: string
  name: string
  slug: string
  brand: string | null
  shortDescription: string | null
  description: string | null
  minAgeMonths: number | null
  maxAgeMonths: number | null
  pricePerDay: number | null
  image: CatalogueImage | null
}

export interface CatalogueCategory {
  id: string
  name: string
  slug: string
  imageUrl: string | null
  products: CatalogueProduct[]
}

export type ProductAttribute = string | number | boolean | null | ProductAttribute[] | { [key: string]: ProductAttribute }

export interface ProductDetails {
  id: string
  category_id: string
  slug: string
  name: string
  brand: string | null
  short_description: string | null
  description: string | null
  dimensions: string | null
  min_age_months: number | null
  max_age_months: number | null
  price_per_day: number | null
  min_weight_kg: number | null
  max_weight_kg: number | null
  safety_standards: string | null
  manual_url: string | null
  accessories: ProductAttribute[]
  specifications: Record<string, ProductAttribute>
  category: { name: string }
  images: CatalogueImage[]
}
