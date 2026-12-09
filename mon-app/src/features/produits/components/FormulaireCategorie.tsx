// CAT01 : formulaire de création / modification d'une catégorie
import { useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseClient } from "../../../lib/supabase";
import { creerSlug, messageErreur, texteOuNull } from "./produitsOutils";
import type { Categorie } from "./produitsOutils";

interface Props {
  categorie?: Categorie;
  onSaved: () => void;
  onCancel: () => void;
}

export default function FormulaireCategorie({
  categorie,
  onSaved,
  onCancel,
}: Props) {
  const [nom, setNom] = useState(categorie?.name ?? "");
  const [slug, setSlug] = useState(categorie?.slug ?? "");
  const [slugManuel, setSlugManuel] = useState(Boolean(categorie));
  const [description, setDescription] = useState(categorie?.description ?? "");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  function changerNom(valeur: string) {
    setNom(valeur);
    if (!slugManuel) setSlug(creerSlug(valeur));
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    const slugFinal = creerSlug(slug);
    if (!nom.trim() || !slugFinal) {
      setErreur("Le nom et le slug sont obligatoires.");
      return;
    }
    setEnvoi(true);
    const supabase = await getSupabaseClient();
    if (!supabase) {
      setErreur("Supabase n’est pas configuré.");
      setEnvoi(false);
      return;
    }
    const valeurs = {
      name: nom.trim(),
      slug: slugFinal,
      description: texteOuNull(description),
    };
    const { error } = categorie
      ? await supabase.from("categories").update(valeurs).eq("id", categorie.id)
      : await supabase.from("categories").insert(valeurs);
    setEnvoi(false);
    if (error) {
      setErreur(messageErreur(error.code));
      return;
    }
    onSaved();
  }

  return (
    <form className="produits__form" onSubmit={enregistrer} noValidate>
      <h2>{categorie ? "Modifier la catégorie" : "Nouvelle catégorie"}</h2>
      <p className="produits__legende">
        <span className="produits__requis">*</span> champ obligatoire
      </p>
      <div className="produits__grille">
        <label>
          <span>
            Nom <b className="produits__requis">*</b>
          </span>
          <input
            value={nom}
            onChange={(e) => changerNom(e.target.value)}
            required
            aria-required="true"
          />
        </label>
        <label>
          <span>
            Slug (adresse) <b className="produits__requis">*</b>
          </span>
          <input
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugManuel(true);
            }}
            required
            aria-required="true"
          />
        </label>
        <label className="produits__large">
          <span>Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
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
