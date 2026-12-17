// STOCK01 : gérer les exemplaires physiques de chaque article
import { Fragment, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseClient } from "../../../lib/supabase";
import "./GestionStock.css";
import ActionsEtat from "./ActionsEtat";
import type { Unite } from "./ActionsEtat";
import ListeATraiter from "./ListeATraiter";
import Historique from "./Historique";
import NavigationAdmin from "../../admin/components/NavigationAdmin";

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
      "id, name, product_units(id, inventory_code, status, maintenance_records(id, status, issue_description), reservation_items(reservation_id, status, end_at))",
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
  const [onglet, setOnglet] = useState("Stock");
  const [stockFaible, setStockFaible] = useState(false);

  useEffect(() => {
    lireArticles()
      .then(setArticles)
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setChargement(false));
  }, []);

  // Compteurs calculés à partir des exemplaires lus dans la base
  function compter(unites: Article["product_units"], ...statuts: string[]) {
    return unites.filter((u) => statuts.includes(u.status)).length;
  }

  const toutes = articles.flatMap((a) => a.product_units);
  const aReapprovisionner = articles.filter((article) => compter(article.product_units, "available") <= 1);
  const enRupture = aReapprovisionner.filter((article) => compter(article.product_units, "available") === 0);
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
      valeur: compter(toutes, "maintenance", "damaged", "retired"),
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
    const article = articles.find((a) => a.id === choisi);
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

  // Détail d'un article, affiché juste sous sa ligne
  function panneau(a: Article) {
    return (
      <section className="stock__panneau">
        <div className="stock__entete">
          <h2>
            {a.name} : {a.product_units.length} exemplaire(s)
          </h2>
          <button type="button" onClick={() => ouvrir("")}>
            Fermer
          </button>
        </div>

        <ul>
          {a.product_units.map((u) => (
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
    );
  }

  return (
    <div className="stock">
      <NavigationAdmin />

      <div className="stock__titre">
        <h1>Stocks &amp; maintenance</h1>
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
            aria-current={nom === onglet || undefined}
            onClick={() => setOnglet(nom)}
          >
            {nom}
          </button>
        ))}
      </div>

      {onglet === "Historique" && <Historique />}

      {onglet === "Nettoyage & maintenance" && (
        <ListeATraiter
          articles={articles}
          onChange={async () => setArticles(await lireArticles())}
        />
      )}

      {onglet === "Stock" && !chargement && !erreur && (
        <label>
          <input type="checkbox" checked={stockFaible} onChange={(event) => {
            setStockFaible(event.target.checked);
            ouvrir("");
          }} />{" "}
          Besoins de réapprovisionnement · {enRupture.length} en rupture,
          {" "}{aReapprovisionner.length - enRupture.length} avec un seul exemplaire disponible
        </label>
      )}

      {onglet === "Stock" && (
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
                if (stockFaible && disponibles > 1) return null;
                const etat =
                  disponibles === 0
                    ? "Indisponible"
                    : disponibles === 1
                      ? "Stock faible"
                      : "Disponible";
                return (
                  <Fragment key={a.id}>
                    <tr>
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
                          onClick={() => ouvrir(choisi === a.id ? "" : a.id)}
                          aria-expanded={choisi === a.id}
                          aria-label={`Gérer ${a.name}`}
                        >
                          Gérer
                        </button>
                      </td>
                    </tr>
                    {choisi === a.id && (
                      <tr className="stock__detail">
                        <td colSpan={5}>{panneau(a)}</td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {stockFaible && !aReapprovisionner.length && (
                <tr><td colSpan={5}>Aucun stock faible.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
