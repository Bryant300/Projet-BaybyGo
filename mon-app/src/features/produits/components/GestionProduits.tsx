// CAT01 : l'agence crée et modifie les produits et les catégories
import { Fragment, useEffect, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabase";
import "../../stock/components/GestionStock.css";
import "./GestionProduits.css";
import NavigationAdmin from "../../admin/components/NavigationAdmin";
import FormulaireProduit from "./FormulaireProduit";
import FormulaireCategorie from "./FormulaireCategorie";
import { messageErreur } from "./produitsOutils";
import type { Categorie, Produit } from "./produitsOutils";

const onglets = ["Produits", "Catégories"];

const colonnesProduit =
  "id, category_id, name, slug, brand, short_description, description, price_per_day, min_age_months, max_age_months, min_weight_kg, max_weight_kg, dimensions, safety_standards, manual_url, accessories, is_active, categories(name)";

async function lireTout() {
  const supabase = await getSupabaseClient();
  if (!supabase)
    throw new Error(
      "Supabase n’est pas configuré : remplissez le fichier .env.local.",
    );
  const [produits, categories] = await Promise.all([
    supabase.from("products").select(colonnesProduit).order("name"),
    supabase
      .from("categories")
      .select("id, name, slug, description, is_active")
      .order("name"),
  ]);
  const erreur = produits.error ?? categories.error;
  if (erreur) throw new Error(messageErreur(erreur.code));
  return {
    produits: produits.data as unknown as Produit[],
    categories: categories.data as Categorie[],
  };
}

export default function GestionProduits() {
  const [produits, setProduits] = useState<Produit[]>([]);
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [onglet, setOnglet] = useState("Produits");
  // "" = rien d'ouvert, "nouveau" = formulaire d'ajout, sinon id de la ligne modifiée
  const [ouvert, setOuvert] = useState("");
  const [recherche, setRecherche] = useState("");

  function appliquer(donnees: Awaited<ReturnType<typeof lireTout>>) {
    setProduits(donnees.produits);
    setCategories(donnees.categories);
    setErreur("");
  }

  async function recharger() {
    try {
      appliquer(await lireTout());
    } catch (e) {
      setErreur((e as Error).message);
    }
  }

  useEffect(() => {
    lireTout()
      .then((donnees) => {
        setProduits(donnees.produits);
        setCategories(donnees.categories);
      })
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setChargement(false));
  }, []);

  async function fermerEtRecharger() {
    setOuvert("");
    await recharger();
  }

  // Pas de suppression réelle : on désactive (le produit disparaît du catalogue public)
  async function changerStatut(
    table: "products" | "categories",
    id: string,
    nom: string,
    actif: boolean,
  ) {
    if (
      actif &&
      !window.confirm(
        `Désactiver « ${nom} » ? Il ne sera plus visible dans le catalogue.`,
      )
    )
      return;
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase
      .from(table)
      .update({ is_active: !actif })
      .eq("id", id);
    if (error) {
      setErreur(messageErreur(error.code));
      return;
    }
    await recharger();
  }

  const filtre = recherche.trim().toLowerCase();
  const produitsVisibles = produits.filter((p) =>
    `${p.name} ${p.brand ?? ""} ${p.categories?.name ?? ""}`
      .toLowerCase()
      .includes(filtre),
  );

  function changerOnglet(nom: string) {
    setOnglet(nom);
    setOuvert("");
  }

  const euros = (n: number) => `${Number(n).toFixed(2).replace(".", ",")} €`;

  const statut = (actif: boolean) => (
    <span
      className={`stock__badge stock__badge--${actif ? "Disponible" : "Indisponible"}`}
    >
      {actif ? "Actif" : "Désactivé"}
    </span>
  );

  return (
    <div className="stock produits">
      <NavigationAdmin />

      <div className="stock__titre">
        <h1>Produits &amp; catégories</h1>
        <button
          type="button"
          onClick={() => setOuvert(ouvert === "nouveau" ? "" : "nouveau")}
        >
          {onglet === "Produits"
            ? "Ajouter un produit"
            : "Ajouter une catégorie"}
        </button>
      </div>

      {chargement && <p>Chargement…</p>}
      {erreur && (
        <p className="stock__erreur" role="alert">
          {erreur}
        </p>
      )}

      <div className="stock__onglets">
        {onglets.map((nom) => (
          <button
            key={nom}
            type="button"
            aria-current={nom === onglet || undefined}
            onClick={() => changerOnglet(nom)}
          >
            {nom}
          </button>
        ))}
      </div>

      {ouvert === "nouveau" && (
        <section className="stock__panneau">
          {onglet === "Produits" ? (
            <FormulaireProduit
              categories={categories}
              onSaved={fermerEtRecharger}
              onCancel={() => setOuvert("")}
            />
          ) : (
            <FormulaireCategorie
              onSaved={fermerEtRecharger}
              onCancel={() => setOuvert("")}
            />
          )}
        </section>
      )}

      {onglet === "Produits" && (
        <>
          <input
            className="stock__recherche"
            type="search"
            placeholder="Rechercher un produit"
            aria-label="Rechercher un produit"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
          <div className="stock__tableau">
            <table>
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Catégorie</th>
                  <th>Prix / jour</th>
                  <th>Statut</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {produitsVisibles.map((p) => (
                  <Fragment key={p.id}>
                    <tr>
                      <td data-label="Produit">{p.name}</td>
                      <td data-label="Catégorie">
                        {p.categories?.name ?? "—"}
                      </td>
                      <td data-label="Prix / jour">{euros(p.price_per_day)}</td>
                      <td data-label="Statut">{statut(p.is_active)}</td>
                      <td data-label="Action">
                        <div className="stock__boutons">
                          <button
                            type="button"
                            onClick={() =>
                              setOuvert(ouvert === p.id ? "" : p.id)
                            }
                          >
                            {ouvert === p.id ? "Fermer" : "Modifier"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              changerStatut(
                                "products",
                                p.id,
                                p.name,
                                p.is_active,
                              )
                            }
                          >
                            {p.is_active ? "Désactiver" : "Réactiver"}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {ouvert === p.id && (
                      <tr className="stock__detail">
                        <td colSpan={5}>
                          <section className="stock__panneau">
                            <FormulaireProduit
                              produit={p}
                              categories={categories}
                              onSaved={fermerEtRecharger}
                              onCancel={() => setOuvert("")}
                            />
                          </section>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                {!chargement && produitsVisibles.length === 0 && (
                  <tr>
                    <td colSpan={5}>Aucun produit.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {onglet === "Catégories" && (
        <div className="stock__tableau">
          <table>
            <thead>
              <tr>
                <th>Catégorie</th>
                <th>Slug</th>
                <th>Produits</th>
                <th>Statut</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <Fragment key={c.id}>
                  <tr>
                    <td data-label="Catégorie">{c.name}</td>
                    <td data-label="Slug">{c.slug}</td>
                    <td data-label="Produits">
                      {produits.filter((p) => p.category_id === c.id).length}
                    </td>
                    <td data-label="Statut">{statut(c.is_active)}</td>
                    <td data-label="Action">
                      <div className="stock__boutons">
                        <button
                          type="button"
                          onClick={() => setOuvert(ouvert === c.id ? "" : c.id)}
                        >
                          {ouvert === c.id ? "Fermer" : "Modifier"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            changerStatut(
                              "categories",
                              c.id,
                              c.name,
                              c.is_active,
                            )
                          }
                        >
                          {c.is_active ? "Désactiver" : "Réactiver"}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {ouvert === c.id && (
                    <tr className="stock__detail">
                      <td colSpan={5}>
                        <section className="stock__panneau">
                          <FormulaireCategorie
                            categorie={c}
                            onSaved={fermerEtRecharger}
                            onCancel={() => setOuvert("")}
                          />
                        </section>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!chargement && categories.length === 0 && (
                <tr>
                  <td colSpan={5}>Aucune catégorie.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
