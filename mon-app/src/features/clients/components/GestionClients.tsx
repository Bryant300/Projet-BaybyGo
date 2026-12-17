// SUIVI01 : l'agence consulte ses clients et l'historique de leurs locations
import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../../stock/components/GestionStock.css";
import "./GestionClients.css";
import NavigationAdmin from "../../admin/components/NavigationAdmin";
import { lireClients } from "./donneesClients";
import type { Client, LocationClient } from "./donneesClients";

const libellesStatut: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  in_progress: "En cours",
  completed: "Terminée",
  cancelled: "Annulée",
};

const libellesCaution: Record<string, string> = {
  pending: "en attente",
  held: "reçue",
  settled: "réglée",
  cancelled: "annulée",
};

const euros = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-BE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const nomComplet = (c: Client) =>
  [c.first_name, c.last_name].filter(Boolean).join(" ") || "Sans nom";

// Noms des produits d'une location, sans doublons
function materiel(l: LocationClient) {
  const noms = new Set(
    l.reservation_items
      .map((i) => i.product_units?.products?.name)
      .filter((n): n is string => Boolean(n)),
  );
  return noms.size > 0 ? [...noms].join(", ") : "—";
}

export default function GestionClients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [locations, setLocations] = useState<LocationClient[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [ouvert, setOuvert] = useState("");
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    lireClients()
      .then((donnees) => {
        setClients(donnees.clients);
        setLocations(donnees.locations);
      })
      .catch((e: Error) => setErreur(e.message))
      .finally(() => setChargement(false));
  }, []);

  const filtre = recherche.trim().toLowerCase();
  const visibles = clients.filter((c) =>
    `${nomComplet(c)} ${c.email ?? ""} ${c.phone ?? ""}`
      .toLowerCase()
      .includes(filtre),
  );

  // Locations d'un client (hors annulées pour les chiffres clés)
  const locationsDe = (id: string) => locations.filter((l) => l.user_id === id);
  const valides = (liste: LocationClient[]) =>
    liste.filter((l) => l.status !== "cancelled");

  function detail(c: Client) {
    const toutes = locationsDe(c.id);
    const comptees = valides(toutes);
    const depense = comptees
      .filter((l) => l.status !== "pending")
      .reduce((somme, l) => somme + Number(l.total_price), 0);

    return (
      <section className="stock__panneau clients__detail">
        <div className="clients__chiffres">
          <div>
            <span>Locations</span>
            <strong>{comptees.length}</strong>
          </div>
          <div>
            <span>Total dépensé</span>
            <strong>{euros.format(depense)}</strong>
          </div>
          <div>
            <span>Dernière location</span>
            <strong>{comptees[0] ? date(comptees[0].pickup_at) : "—"}</strong>
          </div>
        </div>

        <h2>Historique des locations</h2>
        {toutes.length === 0 ? (
          <p>Ce client n’a pas encore de location.</p>
        ) : (
          <ul className="clients__historique">
            {toutes.map((l) => (
              <li key={l.id}>
                <div className="clients__ligne">
                  <Link to={`/admin/reservations?ref=${encodeURIComponent(l.reference)}`}>
                    {l.reference}
                  </Link>
                  <span>
                    {date(l.pickup_at)} → {date(l.return_at)}
                  </span>
                  <span>{materiel(l)}</span>
                  <span
                    className={`stock__badge stock__badge--${
                      l.status === "cancelled"
                        ? "Indisponible"
                        : l.status === "pending"
                          ? "Stock-faible"
                          : "Disponible"
                    }`}
                  >
                    {libellesStatut[l.status] ?? l.status}
                  </span>
                  <span className="clients__total">
                    {euros.format(Number(l.total_price))}
                  </span>
                </div>
                {l.deposits.map((d, i) => (
                  <p className="clients__note" key={i}>
                    Caution : {euros.format(Number(d.amount))} (
                    {libellesCaution[d.status] ?? d.status})
                  </p>
                ))}
                {l.customer_notes && (
                  <p className="clients__note">
                    Note du client : {l.customer_notes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="stock clients">
      <NavigationAdmin />

      <div className="stock__titre">
        <h1>Clients</h1>
      </div>

      {chargement && <p>Chargement…</p>}
      {erreur && (
        <p className="stock__erreur" role="alert">
          {erreur}
        </p>
      )}

      <input
        className="stock__recherche"
        type="search"
        placeholder="Rechercher un client"
        aria-label="Rechercher un client"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
      />

      <div className="stock__tableau">
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>E-mail</th>
              <th>Téléphone</th>
              <th>Inscription</th>
              <th>Locations</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((c) => (
              <Fragment key={c.id}>
                <tr>
                  <td data-label="Client">{nomComplet(c)}</td>
                  <td data-label="E-mail">{c.email ?? "—"}</td>
                  <td data-label="Téléphone">{c.phone ?? "—"}</td>
                  <td data-label="Inscription">{date(c.created_at)}</td>
                  <td data-label="Locations">
                    {valides(locationsDe(c.id)).length}
                  </td>
                  <td data-label="Action">
                    <button
                      type="button"
                      onClick={() => setOuvert(ouvert === c.id ? "" : c.id)}
                    >
                      {ouvert === c.id ? "Fermer" : "Détail"}
                    </button>
                  </td>
                </tr>
                {ouvert === c.id && (
                  <tr className="stock__detail">
                    <td colSpan={6}>{detail(c)}</td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!chargement && visibles.length === 0 && (
              <tr>
                <td colSpan={6}>Aucun client.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
