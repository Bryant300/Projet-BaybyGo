// AGENCE02 : tableau de bord de l'agence (maquette Figma « Tableau de bord »)
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./TableauDeBord.css";
import NavigationAdmin from "./NavigationAdmin";
import ActiviteLocations from "./ActiviteLocations";
import type { JourActivite } from "./ActiviteLocations";
import CalendrierMois from "./CalendrierMois";
import { lireDonnees, minuit } from "./donneesTableauDeBord";
import type { Donnees, Reservation } from "./donneesTableauDeBord";

const libellesStatut: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  in_progress: "En cours",
  completed: "Terminée",
};

const euros = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

const nomClient = (r: Reservation) =>
  [r.profiles?.first_name, r.profiles?.last_name].filter(Boolean).join(" ") ||
  "Client sans nom";

// Premier produit de la réservation, avec « +n » s'il y en a d'autres
function materiel(r: Reservation) {
  const noms = [
    ...new Set(
      r.reservation_items
        .map((i) => i.product_units?.products?.name)
        .filter((n): n is string => Boolean(n)),
    ),
  ];
  if (noms.length === 0) return "—";
  return noms.length === 1 ? noms[0] : `${noms[0]} +${noms.length - 1}`;
}

export default function TableauDeBord() {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState("");
  // Heure de chargement de la page, pour classer les réservations par rapport à « maintenant »
  const [maintenant] = useState(() => new Date());

  useEffect(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  const debutJour = minuit(0, maintenant);
  const finJour = minuit(1, maintenant);
  const debutMois = new Date(
    maintenant.getFullYear(),
    maintenant.getMonth(),
    1,
  );
  const finMois = new Date(
    maintenant.getFullYear(),
    maintenant.getMonth() + 1,
    1,
  );
  const entre = (iso: string, debut: Date, fin: Date) => {
    const d = new Date(iso);
    return d >= debut && d < fin;
  };

  const reservations = donnees?.reservations ?? [];
  const exemplaires = donnees?.exemplaires ?? [];

  const actives = reservations.filter(
    (r) => r.status === "confirmed" || r.status === "in_progress",
  );
  const nouvellesCetteSemaine = actives.filter(
    (r) => new Date(r.created_at) >= minuit(-6, maintenant),
  ).length;
  const retraitsDuJour = reservations.filter((r) =>
    entre(r.pickup_at, debutJour, finJour),
  ).length;
  const retoursProgrammes = reservations.filter(
    (r) =>
      (r.status === "confirmed" || r.status === "in_progress") &&
      entre(r.return_at, debutJour, finJour),
  ).length;
  const retards = reservations.filter(
    (r) => r.status === "in_progress" && new Date(r.return_at) < maintenant,
  ).length;
  const revenusDuMois = reservations
    .filter(
      (r) =>
        ["confirmed", "in_progress", "completed"].includes(r.status) &&
        entre(r.pickup_at, debutMois, finMois),
    )
    .reduce((somme, r) => somme + Number(r.total_price), 0);

  const disponibles = exemplaires.filter(
    (e) => e.status === "available",
  ).length;
  const aControler = exemplaires.filter((e) =>
    ["cleaning", "maintenance", "damaged"].includes(e.status),
  ).length;

  // Produits dont il reste au plus 1 exemplaire disponible
  const parProduit = new Map<string, number>();
  for (const e of exemplaires) {
    const nom = e.products?.name;
    if (!nom) continue;
    parProduit.set(
      nom,
      (parProduit.get(nom) ?? 0) + (e.status === "available" ? 1 : 0),
    );
  }
  const stocksFaibles = [...parProduit]
    .filter(([, dispo]) => dispo <= 1)
    .slice(0, 3);

  const jours: JourActivite[] = Array.from({ length: 7 }, (_, i) => {
    const date = minuit(i - 6, maintenant);
    const suivant = minuit(i - 5, maintenant);
    return {
      date,
      nombre: reservations.filter((r) => entre(r.pickup_at, date, suivant))
        .length,
    };
  });

  const recentes = reservations.slice(0, 5);

  const sousTitre = maintenant
    .toLocaleDateString("fr-BE", {
      weekday: "long",
      day: "numeric",
      month: "long",
    })
    .replace(/^./, (c) => c.toUpperCase());

  const kpi = [
    {
      titre: "Réservations actives",
      valeur: actives.length,
      texte:
        nouvellesCetteSemaine > 0
          ? `↑ ${nouvellesCetteSemaine} cette semaine`
          : "Aucune nouvelle cette semaine",
      vert: nouvellesCetteSemaine > 0,
    },
    {
      titre: "Retraits aujourd’hui",
      valeur: retraitsDuJour,
      texte: `${retoursProgrammes} retour(s) programmé(s)`,
    },
    {
      titre: "Articles disponibles",
      valeur: disponibles,
      texte: `${aControler} à contrôler`,
    },
    {
      titre: "Revenus de location",
      valeur: euros.format(revenusDuMois),
      texte: "Ce mois-ci",
    },
  ];

  const alertes = [
    { texte: "Articles à contrôler", valeur: aControler, ton: "faible" },
    ...(stocksFaibles.length > 0
      ? stocksFaibles.map(([nom, dispo]) => ({
          texte: `Stock faible · ${nom}`,
          valeur: dispo,
          ton: "forte",
        }))
      : [{ texte: "Stock faible", valeur: 0, ton: "faible" }]),
    {
      texte: "Demandes de prolongation",
      valeur: donnees?.prolongations ?? 0,
      ton: "moyenne",
    },
    {
      texte: "Retours en retard",
      valeur: retards,
      ton: retards > 0 ? "forte" : "faible",
    },
  ];

  return (
    <div className="tdb">
      <NavigationAdmin />

      <header className="tdb__entete">
        <p className="tdb__surtitre">Agence · Gestion</p>
        <h1 className="tdb__titre-serif">Tableau de bord</h1>
        <p className="tdb__sous-titre">{sousTitre} · aperçu de l’activité</p>
      </header>

      {!donnees && !erreur && <p>Chargement…</p>}
      {erreur && (
        <p className="tdb__erreur" role="alert">
          {erreur}
        </p>
      )}

      {donnees && (
        <>
          <div className="tdb__kpi">
            {kpi.map((c) => (
              <div className="tdb__carte tdb__kpi-carte" key={c.titre}>
                <span>{c.titre}</span>
                <strong className="tdb__titre-serif">{c.valeur}</strong>
                <small className={c.vert ? "tdb__vert" : undefined}>
                  {c.texte}
                </small>
              </div>
            ))}
          </div>

          <div className="tdb__milieu">
            <ActiviteLocations jours={jours} />

            <section className="tdb__carte">
              <header className="tdb__carte-titre">
                <h2>Alertes et priorités</h2>
              </header>
              <ul className="alertes">
                {alertes.map((a) => (
                  <li key={a.texte}>
                    <span>{a.texte}</span>
                    <b className={`pastille pastille--${a.ton}`}>{a.valeur}</b>
                  </li>
                ))}
              </ul>
              <Link className="tdb__bouton" to="/stock">
                Voir les stocks
              </Link>
            </section>
          </div>

          <CalendrierMois />

          <section className="tdb__carte">
            <header className="tdb__carte-titre">
              <h2>Réservations récentes</h2>
            </header>
            <table className="tdb__table">
              <thead>
                <tr>
                  <th>Référence</th>
                  <th>Client</th>
                  <th>Matériel</th>
                  <th>Retrait</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {recentes.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Référence">
                      <Link to={`/admin/reservations?ref=${encodeURIComponent(r.reference)}`}>
                        {r.reference}
                      </Link>
                    </td>
                    <td data-label="Client">{nomClient(r)}</td>
                    <td data-label="Matériel">{materiel(r)}</td>
                    <td data-label="Retrait">
                      {new Date(r.pickup_at).toLocaleDateString("fr-BE", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </td>
                    <td data-label="Statut">
                      <span className={`statut statut--${r.status}`}>
                        {libellesStatut[r.status] ?? r.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentes.length === 0 && (
                  <tr>
                    <td colSpan={5}>Aucune réservation pour le moment.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
