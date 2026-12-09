// Historique : réparations terminées et locations terminées
import { Fragment, useEffect, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabase";

interface Article {
  name: string;
  product_units: {
    inventory_code: string;
    maintenance_records: {
      id: string;
      status: string;
      issue_description: string;
      resolution_notes: string | null;
      closed_at: string | null;
    }[];
    reservation_items: {
      id: string;
      status: string;
      start_at: string;
      end_at: string;
    }[];
  }[];
}

interface Ligne {
  id: string;
  date: string;
  reference: string;
  article: string;
  type: "Réparation" | "Location";
  details: string[];
}

const jour = (date: string) => new Date(date).toLocaleDateString("fr-BE");

// Transforme les données de la base en une seule liste, la plus récente en haut
function enLignes(articles: Article[]) {
  const lignes: Ligne[] = [];
  for (const a of articles) {
    for (const u of a.product_units) {
      const commun = { reference: u.inventory_code, article: a.name };
      for (const r of u.maintenance_records) {
        if (r.status !== "completed" || !r.closed_at) continue;
        lignes.push({
          ...commun,
          id: r.id,
          date: r.closed_at,
          type: "Réparation",
          details: [
            `Problème : ${r.issue_description}`,
            `Réparation : ${r.resolution_notes ?? "—"}`,
          ],
        });
      }
      for (const r of u.reservation_items) {
        if (r.status !== "completed") continue;
        lignes.push({
          ...commun,
          id: r.id,
          date: r.end_at,
          type: "Location",
          details: [`Du ${jour(r.start_at)} au ${jour(r.end_at)}`],
        });
      }
    }
  }
  return lignes.sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
}

async function lireHistorique() {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error("Supabase n’est pas configuré.");
  const { data, error } = await supabase
    .from("products")
    .select(
      "name, product_units(inventory_code, maintenance_records(id, status, issue_description, resolution_notes, closed_at), reservation_items(id, status, start_at, end_at))",
    );
  if (error) throw new Error("Impossible de lire l’historique.");
  return enLignes(data as unknown as Article[]);
}

export default function Historique() {
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [recherche, setRecherche] = useState("");
  const [ouvert, setOuvert] = useState("");

  useEffect(() => {
    lireHistorique()
      .then(setLignes)
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setChargement(false));
  }, []);

  const texte = recherche.trim().toLowerCase();
  const visibles = lignes.filter((l) =>
    `${l.reference} ${l.article}`.toLowerCase().includes(texte),
  );

  if (chargement) return <p>Chargement…</p>;
  if (erreur)
    return (
      <p className="stock__erreur" role="alert">
        {erreur}
      </p>
    );

  return (
    <>
      <input
        type="search"
        className="stock__recherche"
        placeholder="Référence ou article"
        aria-label="Chercher dans l’historique"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
      />

      {visibles.length === 0 ? (
        <p>Aucun résultat.</p>
      ) : (
        <div className="stock__tableau stock__historique">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Référence</th>
                <th>Article</th>
                <th>Type</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((l) => (
                <Fragment key={l.id}>
                  <tr>
                    <td>{jour(l.date)}</td>
                    <td>{l.reference}</td>
                    <td>{l.article}</td>
                    <td>
                      <span className="stock__badge">{l.type}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        aria-expanded={ouvert === l.id}
                        aria-label={`Détail ${l.type} ${l.reference}`}
                        onClick={() => setOuvert(ouvert === l.id ? "" : l.id)}
                      >
                        Détail {ouvert === l.id ? "▴" : "▾"}
                      </button>
                    </td>
                  </tr>
                  {ouvert === l.id && (
                    <tr className="stock__detail">
                      <td colSpan={5}>
                        {l.details.map((detail) => (
                          <p key={detail}>{detail}</p>
                        ))}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
