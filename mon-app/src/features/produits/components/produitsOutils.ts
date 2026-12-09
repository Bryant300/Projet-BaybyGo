// CAT01 : types et petites fonctions utilisées par la gestion des produits et catégories

export interface Categorie {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
}

export interface Produit {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  brand: string | null;
  short_description: string | null;
  description: string | null;
  price_per_day: number;
  min_age_months: number | null;
  max_age_months: number | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
  dimensions: string | null;
  safety_standards: string | null;
  manual_url: string | null;
  accessories: unknown[] | null;
  is_active: boolean;
  categories: { name: string } | null;
}

// "Poussette compacte" -> "poussette-compacte" (sans accents ni caractères spéciaux)
export function creerSlug(texte: string) {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function messageErreur(code?: string) {
  if (code === "23505") return "Ce slug existe déjà : choisissez-en un autre.";
  if (code === "42501")
    return "Accès refusé : un compte administrateur est nécessaire.";
  if (code === "23514")
    return "Une valeur est refusée par la base (prix négatif, minimum supérieur au maximum…).";
  return "La base de données n’a pas répondu correctement.";
}

// Champ vide -> null, sinon nombre (NaN si ce n'est pas un nombre)
export function nombreOuNull(texte: string) {
  const propre = texte.trim().replace(",", ".");
  return propre === "" ? null : Number(propre);
}

export function texteOuNull(texte: string) {
  const propre = texte.trim();
  return propre === "" ? null : propre;
}
