import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { appeler, connexion, deciderProlongation, horaire, incidents, montant, verifierErreur, type Location } from "./operations";
import BonsLocation from "./BonsLocation";
import PhotosRetour from "./PhotosRetour";

type Props = {
  location: Location;
  envoi: boolean;
  enregistrer: (action: () => Promise<void>) => Promise<void>;
};

function Caution({ location, enregistrer }: Props) {
  const [retenue, setRetenue] = useState("0");
  const caution = location.deposits;
  if (!caution && location.status !== "confirmed") return null;

  function solder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const motif = new FormData(event.currentTarget).get("motif");
    void enregistrer(() => appeler("settle_deposit", {
      p_deposit_id: caution?.id,
      p_retained_amount: Number(retenue),
      p_retention_reason: Number(retenue) > 0 ? motif : null,
    }));
  }

  return (
    <div className="operations__bloc">
      <h3>Caution · simulation</h3>
      {!caution ? (
        <button type="button" onClick={() => enregistrer(() => appeler("create_deposit", {
          p_reservation_id: location.id, p_amount: 300,
        }))}>Simuler la demande de caution de 300 €</button>
      ) : (
        <p>{montant.format(caution.amount)} · {{
          pending: "en attente", held: "reçue", settled: "soldée", cancelled: "annulée",
        }[caution.status]}</p>
      )}
      {caution?.status === "pending" && (
        <div className="operations__ligne">
          {["confirmed", "in_progress"].includes(location.status) && (
            <button type="button" onClick={() => enregistrer(() => appeler("confirm_deposit_receipt", {
              p_deposit_id: caution.id,
            }))}>Simuler la réception</button>
          )}
          <button type="button" onClick={() => enregistrer(() => appeler("cancel_deposit", {
            p_deposit_id: caution.id,
          }))}>Annuler la demande</button>
        </div>
      )}
      {caution?.status === "held" && ["completed", "cancelled"].includes(location.status) && (
        <form className="operations__ligne" onSubmit={solder}>
          {location.status === "completed" && (
            <>
              <label>Retenue (€)
                <input type="number" step="0.01" min="0" max={caution.amount} required
                  value={retenue} onChange={(event) => setRetenue(event.target.value)} />
              </label>
              {Number(retenue) > 0 && <label>Justification<input name="motif" required /></label>}
            </>
          )}
          <button>Simuler la restitution de {montant.format(caution.amount - Number(retenue))}</button>
        </form>
      )}
      {caution?.status === "settled" && (
        <p>Restitué {montant.format(caution.refunded_amount)} · retenu {montant.format(caution.retained_amount)}
          {caution.retention_reason && ` · ${caution.retention_reason}`}</p>
      )}
    </div>
  );
}

function Incidents({ location, enregistrer }: Props) {
  function signaler(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulaire = event.currentTarget;
    const champs = new FormData(formulaire);
    void enregistrer(async () => {
      const client = await connexion();
      const { error } = await client.from("rental_incidents").insert({
        reservation_id: location.id,
        kind: champs.get("kind"),
        description: String(champs.get("description")).trim(),
        simulated_penalty: Number(champs.get("penalty")),
      });
      verifierErreur(error);
      formulaire.reset();
    });
  }

  return (
    <div className="operations__bloc">
      <h3>Incidents et pénalités simulées</h3>
      {location.rental_incidents.map((incident) => (
        <p key={incident.id}>
          {incidents[incident.kind]} · {incident.description} · {montant.format(incident.simulated_penalty)}
        </p>
      ))}
      <form className="operations__ligne" onSubmit={signaler}>
        <label>Incident
          <select name="kind" required defaultValue="">
            <option value="" disabled>Choisir…</option>
            {Object.entries(incidents).map(([code, nom]) => <option value={code} key={code}>{nom}</option>)}
          </select>
        </label>
        <label>Constat<input name="description" required maxLength={1500} /></label>
        <label>Pénalité simulée (€)
          <input type="number" name="penalty" step="0.01" min="0" max="99999999.99" defaultValue="0" required />
        </label>
        <button>Déclarer l’incident</button>
      </form>
      <Link to="/stock">Gérer l’état du matériel en stock</Link>
    </div>
  );
}

export default function ActionsLocation(props: Props) {
  const { location, envoi, enregistrer } = props;
  const depart = location.status === "confirmed";
  const enCours = location.status === "in_progress";

  function enregistrerBon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const observations = new FormData(event.currentTarget).get("observations");
    void enregistrer(() => appeler("record_handover", {
      p_reservation_id: location.id,
      p_direction: depart ? "pickup" : "return",
      p_observations: observations,
    }));
  }

  return (
    <fieldset className="operations__detail" disabled={envoi}>
      <legend>Suivi de {location.reference}</legend>
      {location.customer_notes && <p>Note de la famille · {location.customer_notes}</p>}
      {location.rental_extensions.filter((demande) => demande.status === "pending").map((demande) => (
        <form className="operations__bloc" key={demande.id} onSubmit={(event) => {
          event.preventDefault();
          const motif = new FormData(event.currentTarget).get("motif");
          void enregistrer(() => deciderProlongation("reject_extension", { p_extension_id: demande.id, p_reason: motif }));
        }}>
          <h3>Prolongation jusqu’au {horaire(demande.new_return_at)} · + {montant.format(demande.additional_amount)}</h3>
          <div className="operations__ligne">
            <button type="button" onClick={() => enregistrer(() => deciderProlongation("approve_extension", {
              p_extension_id: demande.id,
            }))}>Accepter la prolongation</button>
            <label>Motif du refus<input name="motif" required /></label>
            <button>Refuser la prolongation</button>
          </div>
        </form>
      ))}
      <Caution {...props} />
      {(depart || enCours) && (
        <form key={`bon-${location.status}`} className="operations__bloc" onSubmit={enregistrerBon}>
          <h3>{depart ? "Départ" : "Déclaration de retour"}</h3>
          <label>Observations visibles par la famille
            <textarea name="observations" rows={2} maxLength={1500} />
          </label>
          <button>{depart ? "Confirmer le retrait et valider le bon" : "Confirmer le retour et valider le bon"}</button>
        </form>
      )}
      <BonsLocation key={`bons-${location.status}`} reservationId={location.id} />
      {(enCours || location.status === "completed") && <Incidents {...props} />}
      {location.status === "completed" && <PhotosRetour reservationId={location.id} />}
    </fieldset>
  );
}
