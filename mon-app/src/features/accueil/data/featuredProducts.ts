export interface FeaturedProduct {
  id: string
  name: string
  category: string
  pricePerDay: number
  description: string
  image?: { src: string; alt: string }
}

// Extrait provisoire de products et categories dans supabase/migrations/seed.sql.
// Le seed ne contient aucune ligne dans product_images.
export const featuredProducts: readonly FeaturedProduct[] = [
  {
    id: 'b0ab15e1-1319-4a46-b916-ee11d96e93a4',
    name: 'Poussette compacte YOYO²',
    category: 'Poussettes',
    pricePerDay: 6.50,
    description: 'Compacte et légère, idéale pour les déplacements en famille.',
  },
  {
    id: '9d3f22da-974f-490a-a17f-a5f775ebd61c',
    name: 'Siège auto Cloud T',
    category: 'Sièges auto',
    pricePerDay: 7.20,
    description: 'Siège auto pour les déplacements en voiture.',
  },
  {
    id: '5bade96c-aaeb-44e5-a962-b6bb8a1daf48',
    name: 'Chaise haute Tripp Trapp',
    category: 'Chaises hautes',
    pricePerDay: 4.20,
    description: 'Chaise haute pour les repas en famille.',
  },
  {
    id: 'd324148e-60a5-480b-a09e-cf3c2b0680c9',
    name: 'Lit parapluie Light',
    category: 'Lits',
    pricePerDay: 5.00,
    description: 'Lit de voyage pour les déplacements.',
  },
]
