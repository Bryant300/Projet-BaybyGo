// CAT01 : formulaire de création / modification d'un produit
import { useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseClient } from "../../../lib/supabase";
import {
  creerSlug,
  messageErreur,
  nombreOuNull,
  texteOuNull,
} from "./produitsOutils";
import type { Categorie, Produit } from "./produitsOutils";

interface Props {
  produit?: Produit;
  categories: Categorie[];
  onSaved: () => void;
  onCancel: () => void;
}

const texte = (v: unknown) => (v === null || v === undefined ? "" : String(v));

// Un accessoire par ligne ; si l'accessoire n'est pas du texte simple, on l'affiche tel quel
function accessoiresEnTexte(liste: unknown[] | null) {
  return (liste ?? [])
    .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
    .join("\n");
}

export default function FormulaireProduit({
  produit,
  categories,
  onSaved,
  onCancel,
}: Props) {
  const departAccessoires = accessoiresEnTexte(produit?.accessories ?? null);
  const [v, setV] = useState({
    nom: texte(produit?.name),
    slug: texte(produit?.slug),
    categorie: texte(produit?.category_id),
    prix: texte(produit?.price_per_day),
    marque: texte(produit?.brand),
    courte: texte(produit?.short_description),
    description: texte(produit?.description),
    ageMin: texte(produit?.min_age_months),
    ageMax: texte(produit?.max_age_months),
    poidsMin: texte(produit?.min_weight_kg),
    poidsMax: texte(produit?.max_weight_kg),
    dimensions: texte(produit?.dimensions),
    normes: texte(produit?.safety_standards),
    manuel: texte(produit?.manual_url),
    accessoires: departAccessoires,
  });
  const [slugManuel, setSlugManuel] = useState(Boolean(produit));
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  function maj(champ: keyof typeof v, valeur: string) {
    setV((ancien) => {
      const suite = { ...ancien, [champ]: valeur };
      if (champ === "nom" && !slugManuel) suite.slug = creerSlug(valeur);
      return suite;
    });
  }

  // Renvoie le message d'erreur à afficher, ou "" si tout est correct
  function verifier(nombres: Record<string, number | null>) {
    if (!v.nom.trim() || !creerSlug(v.slug) || !v.categorie)
      return "Le nom, le slug et la catégorie sont obligatoires.";
    const prix = nombres.prix;
    if (prix === null || Number.isNaN(prix) || prix < 0)
      return "Le prix par jour est obligatoire et doit être un nombre positif.";
    if (Object.values(nombres).some((n) => n !== null && Number.isNaN(n)))
      return "Les âges et poids doivent être des nombres.";
    if (
      (nombres.ageMin ?? 0) < 0 ||
      (nombres.poidsMin ?? 0) < 0 ||
      (nombres.ageMax ?? 0) < 0 ||
      (nombres.poidsMax ?? 0) < 0
    )
      return "Les âges et poids ne peuvent pas être négatifs.";
    if (
      nombres.ageMin !== null &&
      nombres.ageMax !== null &&
      nombres.ageMax < nombres.ageMin
    )
      return "L’âge maximum doit être supérieur ou égal à l’âge minimum.";
    if (
      nombres.poidsMin !== null &&
      nombres.poidsMax !== null &&
      nombres.poidsMax < nombres.poidsMin
    )
      return "Le poids maximum doit être supérieur ou égal au poids minimum.";
    return "";
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    const nombres = {
      prix: nombreOuNull(v.prix),
      ageMin: nombreOuNull(v.ageMin),
      ageMax: nombreOuNull(v.ageMax),
      poidsMin: nombreOuNull(v.poidsMin),
      poidsMax: nombreOuNull(v.poidsMax),
    };
    const probleme = verifier(nombres);
    if (probleme) {
      setErreur(probleme);
      return;
    }

    const valeurs: Record<string, unknown> = {
      category_id: v.categorie,
      name: v.nom.trim(),
      slug: creerSlug(v.slug),
      brand: texteOuNull(v.marque),
      short_description: texteOuNull(v.courte),
      description: texteOuNull(v.description),
      price_per_day: nombres.prix,
      min_age_months: nombres.ageMin,
      max_age_months: nombres.ageMax,
      min_weight_kg: nombres.poidsMin,
      max_weight_kg: nombres.poidsMax,
      dimensions: texteOuNull(v.dimensions),
      safety_standards: texteOuNull(v.normes),
      manual_url: texteOuNull(v.manuel),
    };
    // Les accessoires ne sont réécrits que s'ils ont été modifiés (évite d'abîmer d'anciennes données)
    if (!produit || v.accessoires !== departAccessoires) {
      valeurs.accessories = v.accessoires
        .split("\n")
        .map((ligne) => ligne.trim())
        .filter(Boolean);
    }

    setEnvoi(true);
    const supabase = await getSupabaseClient();
    if (!supabase) {
      setErreur("Supabase n’est pas configuré.");
      setEnvoi(false);
      return;
    }
    const { error } = produit
      ? await supabase.from("products").update(valeurs).eq("id", produit.id)
      : await supabase.from("products").insert(valeurs);
    setEnvoi(false);
    if (error) {
      setErreur(messageErreur(error.code));
      return;
    }
    onSaved();
  }

  const requis = <b className="produits__requis">*</b>;

  return (
    <form className="produits__form" onSubmit={enregistrer} noValidate>
      <h2>{produit ? `Modifier : ${produit.name}` : "Nouveau produit"}</h2>
      <p className="produits__legende">
        <span className="produits__requis">*</span> champ obligatoire
      </p>

      <div className="produits__grille">
        <label>
          <span>Nom {requis}</span>
          <input
            value={v.nom}
            onChange={(e) => maj("nom", e.target.value)}
            aria-required="true"
          />
        </label>
        <label>
          <span>Slug (adresse) {requis}</span>
          <input
            value={v.slug}
            onChange={(e) => {
              maj("slug", e.target.value);
              setSlugManuel(true);
            }}
            aria-required="true"
          />
        </label>
        <label>
          <span>Catégorie {requis}</span>
          <select
            value={v.categorie}
            onChange={(e) => maj("categorie", e.target.value)}
            aria-required="true"
          >
            <option value="">Choisir…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.is_active ? "" : " (désactivée)"}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Prix par jour (€) {requis}</span>
          <input
            inputMode="decimal"
            value={v.prix}
            onChange={(e) => maj("prix", e.target.value)}
            aria-required="true"
          />
        </label>
        <label>
          <span>Marque</span>
          <input
            value={v.marque}
            onChange={(e) => maj("marque", e.target.value)}
          />
        </label>
        <label>
          <span>Dimensions</span>
          <input
            value={v.dimensions}
            onChange={(e) => maj("dimensions", e.target.value)}
          />
        </label>
        <label>
          <span>Âge minimum (mois)</span>
          <input
            inputMode="numeric"
            value={v.ageMin}
            onChange={(e) => maj("ageMin", e.target.value)}
          />
        </label>
        <label>
          <span>Âge maximum (mois)</span>
          <input
            inputMode="numeric"
            value={v.ageMax}
            onChange={(e) => maj("ageMax", e.target.value)}
          />
        </label>
        <label>
          <span>Poids minimum (kg)</span>
          <input
            inputMode="decimal"
            value={v.poidsMin}
            onChange={(e) => maj("poidsMin", e.target.value)}
          />
        </label>
        <label>
          <span>Poids maximum (kg)</span>
          <input
            inputMode="decimal"
            value={v.poidsMax}
            onChange={(e) => maj("poidsMax", e.target.value)}
          />
        </label>
        <label className="produits__large">
          <span>Description courte</span>
          <input
            value={v.courte}
            onChange={(e) => maj("courte", e.target.value)}
          />
        </label>
        <label className="produits__large">
          <span>Description</span>
          <textarea
            rows={4}
            value={v.description}
            onChange={(e) => maj("description", e.target.value)}
          />
        </label>
        <label className="produits__large">
          <span>Normes de sécurité</span>
          <input
            value={v.normes}
            onChange={(e) => maj("normes", e.target.value)}
          />
        </label>
        <label className="produits__large">
          <span>Lien vers le manuel</span>
          <input
            inputMode="url"
            value={v.manuel}
            onChange={(e) => maj("manuel", e.target.value)}
          />
        </label>
        <label className="produits__large">
          <span>Accessoires fournis (un par ligne)</span>
          <textarea
            rows={3}
            value={v.accessoires}
            onChange={(e) => maj("accessoires", e.target.value)}
          />
        </label>
      </div>

      {erreur && (
        <p className="stock__erreur" role="alert">
          {erreur}
        </p>
      )}
      <div className="stock__actions">
        <button type="submit" disabled={envoi}>
          {envoi ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button type="button" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </form>
  );
}
