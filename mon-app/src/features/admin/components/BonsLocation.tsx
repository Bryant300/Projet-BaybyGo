import { useCallback } from "react";
import { useAuth } from "../../auth/useAuth";
import { appeler, connexion, horaire, verifierErreur } from "./operations";
import { useDonneesAgence } from "./useDonneesAgence";
import "./Operations.css";

interface Bon {
  direction: "pickup" | "return";
  reference: string;
  equipment: string[];
  observations: string | null;
  approved_at: string;
  customer_approved_at: string | null;
}

export default function BonsLocation({ reservationId }: { reservationId: string }) {
  const { profile } = useAuth();
  return <Bons key={reservationId + profile?.id} reservationId={reservationId} famille={profile?.role === "customer"} />;
}

function Bons({ reservationId, famille }: { reservationId: string; famille: boolean }) {
  const lire = useCallback(async () => {
    const client = await connexion();
    const { data, error } = await client.from("rental_slips")
      .select("direction,reference,equipment,observations,approved_at,customer_approved_at")
      .eq("reservation_id", reservationId).order("approved_at");
    verifierErreur(error);
    return data as Bon[];
  }, [reservationId]);
  const { donnees, erreur, envoi, enregistrer, actualiser } = useDonneesAgence(lire);
  if (!erreur && !donnees?.length) return null;

  return (
    <section className="operations bons-location" aria-label="Bons de location">
      {erreur && <p role="alert">{erreur} <button type="button" onClick={actualiser}>Actualiser les bons</button></p>}
      {donnees?.map((bon) => (
        <article className="operations__bloc" key={bon.direction}>
          <h3>Bon de {bon.direction === "pickup" ? "départ" : "retour"} · {bon.reference}</h3>
          <p>{bon.equipment.join(", ")}</p>
          {bon.observations && <p>{bon.observations}</p>}
          <p>Validé par l’agence le {horaire(bon.approved_at)}</p>
          {bon.customer_approved_at ? (
            <p>Validé par la famille le {horaire(bon.customer_approved_at)}</p>
          ) : famille ? (
            <button type="button" disabled={envoi} onClick={() => enregistrer(() => appeler("approve_my_slip", {
              p_reservation_id: reservationId, p_direction: bon.direction,
            }))}>
              Je valide le bon de {bon.direction === "pickup" ? "départ" : "retour"}
            </button>
          ) : <p>En attente de validation par la famille.</p>}
        </article>
      ))}
    </section>
  );
}
