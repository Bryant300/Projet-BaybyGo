// STOCK01 : gérer les exemplaires physiques de chaque article
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseClient } from "../../../lib/supabase";
import "./GestionStock.css";
import ActionsEtat from "./ActionsEtat";
import type { Unite } from "./ActionsEtat";

interface Article {
  id: string;
  name: string;
  product_units: Unite[];
}

const onglets = ["Stock", "Historique", "Nettoyage & maintenance"];

const libelles: Record<string, string> = {
  available: "Disponible",
  rented: "Loué",
  cleaning: "À nettoyer",
  maintenance: "En réparation",
  damaged: "Défectueux",
  retired: "Retiré",
};

// Lecture : chaque article avec ses exemplaires (réservée aux admins par la base)
async function lireArticles() {
  const supabase = await getSupabaseClient();
  if (!supabase)
    throw new Error(
      "Supabase n’est pas configuré : remplissez le fichier .env.local.",
    );
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, name, product_units(id, inventory_code, status, maintenance_records(id, status), reservation_items(reservation_id, status))",
    )
    .order("name")
    .order("inventory_code", { referencedTable: "product_units" });
  if (error) throw new Error(messageErreur(error.code));
  return data as Article[];
}

function messageErreur(code: string) {
  if (code === "23505") return "Cette référence existe déjà.";
  if (code === "42501")
    return "Accès refusé : un compte administrateur est nécessaire.";
  return "La base de données n’a pas répondu correctement.";
}

export default function GestionStock() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [choisi, setChoisi] = useState("");
  const [reference, setReference] = useState("");
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    lireArticles()
      .then(setArticles)
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setChargement(false));
  }, []);

  const article = articles.find((a) => a.id === choisi);

  // Compteurs calculés à partir des exemplaires lus dans la base
  function compter(unites: Article["product_units"], ...statuts: string[]) {
    return unites.filter((u) => statuts.includes(u.status)).length;
  }

  const toutes = articles.flatMap((a) => a.product_units);
  const compteurs = [
    {
      titre: "Disponibles",
      texte: "Prêts à louer",
      valeur: compter(toutes, "available"),
    },
    {
      titre: "En location",
      texte: "Suivi actif",
      valeur: compter(toutes, "rented"),
    },
    {
      titre: "À nettoyer",
      texte: "Après retour",
      valeur: compter(toutes, "cleaning"),
    },
    {
      titre: "Défectueux",
      texte: "Retirés du stock",
      valeur: compter(toutes, "maintenance", "damaged"),
    },
  ];

  function ouvrir(id: string) {
    setChoisi(id);
    setReference("");
    setErreur("");
  }

  // Écriture : nouvel exemplaire lié à l'article, puis relecture de la base
  async function ajouter(event: FormEvent) {
    event.preventDefault();
    const code = reference.trim().toUpperCase();
    if (!article) return;
    if (!code) return setErreur("La référence est obligatoire.");

    setEnvoi(true);
    setErreur("");
    try {
      const supabase = await getSupabaseClient();
      if (!supabase)
        throw new Error(
          "Supabase n’est pas configuré : remplissez le fichier .env.local.",
        );
      const { error } = await supabase
        .from("product_units")
        .insert({ product_id: article.id, inventory_code: code });
      if (error) throw new Error(messageErreur(error.code));
      setReference("");
      setArticles(await lireArticles());
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="stock">
      <div className="stock__titre">
        <h1>Stocks &amp; maintenance</h1>
        <button type="button" className="stock__controles" disabled>
          Contrôles <span aria-hidden="true">→</span>
        </button>
      </div>

      {chargement && <p>Chargement…</p>}
      {erreur && (
        <p className="stock__erreur" role="alert">
          {erreur}
        </p>
      )}

      <div className="stock__compteurs">
        {compteurs.map((c) => (
          <div key={c.titre}>
            <span>{c.titre}</span>
            <strong>{c.valeur}</strong>
            <small>{c.texte}</small>
          </div>
        ))}
      </div>

      <div className="stock__onglets">
        {onglets.map((nom) => (
          <button
            key={nom}
            type="button"
            aria-current={nom === "Stock" || undefined}
            disabled={nom !== "Stock"}
          >
            {nom}
          </button>
        ))}
      </div>

      <div className="stock__tableau">
        <table>
          <thead>
            <tr>
              <th>Référence</th>
              <th>Article</th>
              <th>Disponibles</th>
              <th>État</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {articles.map((a, index) => {
              const disponibles = compter(a.product_units, "available");
              const etat =
                disponibles === 0
                  ? "Indisponible"
                  : disponibles === 1
                    ? "Stock faible"
                    : "Disponible";
              return (
                <tr key={a.id}>
                  {/* La base n'a pas de référence article : numéro d'ordre pour l'affichage */}
                  <td>ART-{String(index + 1).padStart(3, "0")}</td>
                  <td>{a.name}</td>
                  <td>{disponibles}</td>
                  <td>
                    <span
                      className={`stock__badge stock__badge--${etat.replace(" ", "-")}`}
                    >
                      {etat}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => ouvrir(a.id)}
                      aria-label={`Gérer ${a.name}`}
                    >
                      Gérer
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {article && (
        <section className="stock__panneau">
          <div className="stock__entete">
            <h2>
              {article.name} : {article.product_units.length} exemplaire(s)
            </h2>
            <button type="button" onClick={() => ouvrir("")}>
              Fermer
            </button>
          </div>

          <ul>
            {article.product_units.map((u) => (
              <li key={u.id}>
                <strong>{u.inventory_code}</strong>
                <span className={`stock__badge stock__badge--${u.status}`}>
                  {libelles[u.status]}
                </span>
                <ActionsEtat
                  key={u.status}
                  unite={u}
                  onChange={async () => setArticles(await lireArticles())}
                />
              </li>
            ))}
          </ul>

          <form onSubmit={ajouter}>
            <label>
              Nouvel exemplaire{" "}
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
            <button type="submit" disabled={envoi}>
              {envoi ? "Ajout…" : "Ajouter"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
