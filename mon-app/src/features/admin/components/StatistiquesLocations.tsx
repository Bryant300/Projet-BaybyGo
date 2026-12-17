import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import NavigationAdmin from "./NavigationAdmin";
import { connexion, horaire, verifierErreur } from "./operations";
import { useDonneesAgence } from "./useDonneesAgence";
import "./TableauDeBord.css";
import "./Operations.css";

interface Ligne {
  product_id: string;
  product_name: string;
  rentals: number;
  days: number;
}

interface Operation {
  id: string;
  created_at: string;
  event: string;
  reservations: { reference: string } | null;
}

async function statistiques() {
  const client = await connexion();
  const { data, error } = await client.rpc("agency_rental_statistics");
  verifierErreur(error);
  return data as Ligne[];
}

function Journal() {
  const [page, setPage] = useState(0);
  const taille = 20;
  const lire = useCallback(async () => {
    const client = await connexion();
    const { data, error } = await client.from("operation_log")
      .select("id,created_at,event,reservations(reference)")
      .order("created_at", { ascending: false }).order("id").range(page * taille, (page + 1) * taille);
    verifierErreur(error);
    return data as unknown as Operation[];
  }, [page]);
  const { donnees, erreur, actualiser } = useDonneesAgence(lire);
  return (
    <section className="tdb__carte">
      <h2>Journal des opérations</h2>
      {erreur && <p role="alert">{erreur}</p>}
      {!donnees && !erreur && <p role="status">Chargement du journal…</p>}
      {!erreur && donnees?.length === 0 && <p>Aucune opération à afficher.</p>}
      {!erreur && donnees?.slice(0, taille).map((operation) => (
        <p key={operation.id}>
          <time dateTime={operation.created_at}>{horaire(operation.created_at)}</time> · {operation.event}{" "}
          {operation.reservations && (
            <Link to={`/admin/reservations?ref=${encodeURIComponent(operation.reservations.reference)}`}>
              {operation.reservations.reference}
            </Link>
          )}
        </p>
      ))}
      <div className="operations__ligne">
        <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>Précédent</button>
        <span>Page {page + 1}</span>
        <button type="button" disabled={!donnees || donnees.length <= taille} onClick={() => setPage(page + 1)}>Suivant</button>
        <button type="button" onClick={actualiser}>Actualiser le journal</button>
      </div>
    </section>
  );
}

export default function StatistiquesLocations() {
  const { donnees, erreur, actualiser } = useDonneesAgence(statistiques);
  return (
    <div className="tdb operations">
      <NavigationAdmin />
      <h1 className="tdb__titre-serif">Statistiques de location</h1>
      <section className="tdb__carte">
        <h2>Exemplaires loués et jours facturés · locations en cours et terminées</h2>
        {erreur && <p role="alert">{erreur} <button type="button" onClick={actualiser}>Actualiser</button></p>}
        {!donnees && !erreur && <p role="status">Chargement des statistiques…</p>}
        {donnees?.length === 0 && <p>Aucun article à afficher.</p>}
        {donnees?.map((ligne) => (
          <div className="operations__ligne" key={ligne.product_id}>
            <strong>{ligne.product_name}</strong>
            <span>{ligne.rentals} location(s) · {ligne.days} jour(s)</span>
          </div>
        ))}
      </section>
      <Journal />
    </div>
  );
}
