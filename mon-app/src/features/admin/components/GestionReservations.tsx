import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cleJour } from "./donneesTableauDeBord";
import { articles, horaire, lireLocations, montant, nomFamille, statuts, type Location } from "./operations";
import { useDonneesAgence } from "./useDonneesAgence";
import ActionsLocation from "./ActionsLocation";
import NavigationAdmin from "./NavigationAdmin";
import "./TableauDeBord.css";
import "./Operations.css";

function creneaux(locations: Location[], jour: string) {
  const planning = new Map<string, string[]>();
  for (const location of locations) {
    if (location.status === "cancelled") continue;
    for (const [type, iso] of [["Retrait", location.pickup_at], ["Retour", location.return_at]]) {
      const date = new Date(iso);
      if (cleJour(date) !== jour) continue;
      const heure = date.toLocaleTimeString("fr-BE", { hour: "2-digit", minute: "2-digit" });
      const mouvements = planning.get(heure) ?? [];
      mouvements.push(`${type} · ${location.reference}`);
      planning.set(heure, mouvements);
    }
  }
  return [...planning].sort(([heure], [autre]) => heure.localeCompare(autre));
}

export default function GestionReservations() {
  const [parametres] = useSearchParams();
  const [recherche, setRecherche] = useState(parametres.get("ref") ?? "");
  const [statut, setStatut] = useState("");
  const [jour, setJour] = useState(parametres.get("jour") ?? "");
  const [ouverte, setOuverte] = useState(parametres.get("ref") ?? "");
  const [prolongations, setProlongations] = useState(false);
  const { donnees, erreur, envoi, enregistrer, actualiser } = useDonneesAgence(lireLocations);
  const filtre = recherche.trim().toLocaleLowerCase("fr");
  const resultats = (donnees ?? []).filter((location) =>
    (!statut || statut === location.status) &&
    (!prolongations || location.rental_extensions.some((demande) => demande.status === "pending")) &&
    (!jour || [location.pickup_at, location.return_at].some((date) => cleJour(new Date(date)) === jour)) &&
    [location.reference, nomFamille(location), articles(location)].some((texte) => texte.toLocaleLowerCase("fr").includes(filtre)),
  );
  const planning = jour && donnees ? creneaux(donnees, jour) : [];

  return (
    <div className="tdb operations">
      <NavigationAdmin />
      <h1 className="tdb__titre-serif">Réservations</h1>
      <div className="operations__ligne">
        <label>Référence, famille ou article
          <input type="search" value={recherche} onChange={(event) => setRecherche(event.target.value)} />
        </label>
        <label>Statut
          <select value={statut} onChange={(event) => setStatut(event.target.value)}>
            <option value="">Tous les statuts</option>
            {Object.entries(statuts).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
          </select>
        </label>
        <label>Jour de départ ou de retour
          <input type="date" value={jour} onChange={(event) => setJour(event.target.value)} />
        </label>
        <label className="operations__case">
          <input type="checkbox" checked={prolongations} onChange={(event) => setProlongations(event.target.checked)} />
          Prolongations en attente
        </label>
        <button type="button" disabled={envoi} onClick={actualiser}>Actualiser</button>
      </div>
      {jour && donnees && (
        <section className="tdb__carte">
          <h2>Créneaux de toute l’agence · {new Date(jour + "T12:00").toLocaleDateString("fr-BE")}</h2>
          {planning.map(([heure, mouvements]) => (
            <p key={heure}><strong>{heure} ({mouvements.length})</strong> · {mouvements.join(", ")}</p>
          ))}
          {!planning.length && <p>Aucun mouvement prévu.</p>}
        </section>
      )}
      {!donnees && !erreur && <p role="status">Chargement des réservations…</p>}
      {donnees && <p role="status">{resultats.length} réservation(s)</p>}
      {erreur && !resultats.some((location) => location.reference === ouverte) && <p role="alert">{erreur}</p>}
      {resultats.map((location) => (
        <article className="tdb__carte" key={location.id}>
          <div className="operations__ligne">
            <h2>{location.reference} · {nomFamille(location)}</h2>
            <span className={`statut statut--${location.status}`}>{statuts[location.status]}</span>
            <strong>{montant.format(location.total_price)}</strong>
          </div>
          <p>{articles(location)}</p>
          <p>Retrait le {horaire(location.pickup_at)} · Retour le {horaire(location.return_at)}</p>
          <button type="button" aria-expanded={ouverte === location.reference} disabled={envoi}
            onClick={() => setOuverte(ouverte === location.reference ? "" : location.reference)}>
            {ouverte === location.reference ? "Fermer" : "Gérer"} {location.reference}
          </button>
          {ouverte === location.reference && (
            <>
              {erreur && <p role="alert">{erreur}</p>}
              <ActionsLocation location={location} envoi={envoi} enregistrer={enregistrer} />
            </>
          )}
        </article>
      ))}
    </div>
  );
}
