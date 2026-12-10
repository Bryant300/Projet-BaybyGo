export interface Review {
  id: string
  rating: number
  comment: string
  created_at: string
}

export interface ProductReviewSummary {
  average_rating: number | null
  review_count: number
}
