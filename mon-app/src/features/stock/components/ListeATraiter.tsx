// STOCK03 : afficher les produits à nettoyer ou à réparer
import { useState } from "react";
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

  // Tous les exemplaires, avec le nom de leur article
  const exemplaires = articles.flatMap((a) =>
    a.product_units.map((u) => ({ ...u, article: a.name })),
  );

  return (
    <>
      {groupes.map((groupe) => {
        const liste = exemplaires.filter((u) =>
          groupe.statuts.includes(u.status),
        );
        return (
          <section key={groupe.titre} className="stock__panneau">
            <h2>
              {groupe.titre} ({liste.length})
            </h2>
            {liste.length === 0 ? (
              <p>Aucun exemplaire.</p>
            ) : (
              <ul>
                {liste.map((u) => {
                  // Le problème noté sur la réparation pas encore terminée
                  const probleme = u.maintenance_records.find(
                    (r) => r.status !== "completed",
                  )?.issue_description;
                  return (
                    <li key={u.id}>
                      <strong>{u.inventory_code}</strong>
                      <span>{u.article}</span>
                      <span
                        className={`stock__badge stock__badge--${u.status}`}
                      >
                        {libelles[u.status]}
                      </span>
                      {probleme && (
                        <button
                          type="button"
                          aria-expanded={ouvert === u.id}
                          aria-label={`Voir le problème de ${u.inventory_code}`}
                          onClick={() => setOuvert(ouvert === u.id ? "" : u.id)}
                        >
                          Problème {ouvert === u.id ? "▴" : "▾"}
                        </button>
                      )}
                      <ActionsEtat
                        key={u.status}
                        unite={u}
                        onChange={onChange}
                      />
                      {probleme && ouvert === u.id && (
                        <p className="stock__probleme">{probleme}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
