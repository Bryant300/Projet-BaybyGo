// STOCK03 : afficher les produits à nettoyer ou à réparer
import { Fragment, useState } from "react";
import ActionsEtat from "./ActionsEtat";
import type { Unite } from "./ActionsEtat";

interface Props {
  articles: { id: string; name: string; product_units: Unite[] }[];
  onChange: () => Promise<void>;
}

const groupes = [
  { titre: "À nettoyer", statuts: ["cleaning"] },
  { titre: "À réparer", statuts: ["maintenance", "damaged"] },
];

const libelles: Record<string, string> = {
  cleaning: "À nettoyer",
  maintenance: "En réparation",
  damaged: "Défectueux",
};

export default function ListeATraiter({ articles, onChange }: Props) {
  // L'exemplaire dont le problème est déplié
  const [ouvert, setOuvert] = useState("");
  const [recherche, setRecherche] = useState("");

  // Tous les exemplaires, avec le nom de leur article, filtrés par la recherche
  const texte = recherche.trim().toLowerCase();
  const exemplaires = articles
    .flatMap((a) => a.product_units.map((u) => ({ ...u, article: a.name })))
    .filter((u) =>
      `${u.inventory_code} ${u.article}`.toLowerCase().includes(texte),
    );

  return (
    <>
      <input
        type="search"
        className="stock__recherche"
        placeholder="Référence ou article"
        aria-label="Chercher un exemplaire à traiter"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
      />

      {groupes.map((groupe) => {
        const liste = exemplaires.filter((u) =>
          groupe.statuts.includes(u.status),
        );
        return (
          <Fragment key={groupe.titre}>
            <h2>
              {groupe.titre} ({liste.length})
            </h2>
            {liste.length === 0 ? (
              <p>Aucun exemplaire.</p>
            ) : (
              <div className="stock__tableau stock__traiter">
                <table>
                  <thead>
                    <tr>
                      <th>Référence</th>
                      <th>Article</th>
                      <th>État</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liste.map((u) => {
                      // Le problème noté sur la réparation pas encore terminée
                      const probleme = u.maintenance_records.find(
                        (r) => r.status !== "completed",
                      )?.issue_description;
                      return (
                        <Fragment key={u.id}>
                          <tr>
                            <td>{u.inventory_code}</td>
                            <td>{u.article}</td>
                            <td>
                              <span
                                className={`stock__badge stock__badge--${u.status}`}
                              >
                                {libelles[u.status]}
                              </span>
                            </td>
                            <td>
                              <div className="stock__boutons">
                                {probleme && (
                                  <button
                                    type="button"
                                    aria-expanded={ouvert === u.id}
                                    aria-label={`Voir le problème de ${u.inventory_code}`}
                                    onClick={() =>
                                      setOuvert(ouvert === u.id ? "" : u.id)
                                    }
                                  >
                                    Problème {ouvert === u.id ? "▴" : "▾"}
                                  </button>
                                )}
                                <ActionsEtat
                                  key={u.status}
                                  unite={u}
                                  onChange={onChange}
                                />
                              </div>
                            </td>
                          </tr>
                          {probleme && ouvert === u.id && (
                            <tr className="stock__detail">
                              <td colSpan={4}>
                                <p className="stock__probleme">{probleme}</p>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
