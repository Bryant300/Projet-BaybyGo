// STOCK02 : faire avancer l'état d'un exemplaire
import { useState } from "react";
import { getSupabaseClient } from "../../../lib/supabase";

export interface Unite {
  id: string;
  inventory_code: string;
  status: string;
  maintenance_records: { id: string; status: string }[];
  reservation_items: { reservation_id: string; status: string }[];
}

interface Props {
  unite: Unite;
  onChange: () => Promise<void>;
}

export default function ActionsEtat({ unite, onChange }: Props) {
  const [note, setNote] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  // La réparation en cours pour cet exemplaire, s'il y en a une
  const reparation = unite.maintenance_records.find(
    (r) => r.status === "open" || r.status === "in_progress",
  );
  // La location en cours, pour pouvoir enregistrer le retour
  const location = unite.reservation_items.find(
    (r) => r.status === "in_progress",
  );
  const horsService =
    unite.status === "maintenance" || unite.status === "damaged";

  // Le statut ne se modifie pas directement : on appelle les fonctions de la base
  async function executer(...appels: [string, object][]) {
    setEnvoi(true);
    setErreur("");
    try {
      const supabase = await getSupabaseClient();
      if (!supabase) throw new Error("Supabase n’est pas configuré.");
      for (const [fonction, parametres] of appels) {
        const { error } = await supabase.rpc(fonction, parametres);
        if (error?.code === "42501")
          throw new Error("Accès refusé : un compte administrateur est nécessaire.");
        // P0001 = refus expliqué par la base (message en français)
        if (error?.code === "P0001") throw new Error(error.message);
        if (error) throw new Error("La base de données n’a pas répondu correctement.");
      }
      setNote("");
      await onChange();
    } catch (e) {
      setErreur((e as Error).message);
      // Relecture : un premier appel a pu réussir avant l'erreur
      await onChange().catch(() => {});
    } finally {
      setEnvoi(false);
    }
  }

  // Une description est obligatoire pour signaler ou clôturer un problème
  function avecNote(fonction: string, parametres: object, champ: string) {
    if (!note.trim()) return setErreur("La description est obligatoire.");
    executer([fonction, { ...parametres, [champ]: note.trim() }]);
  }

  const champNote = (
    <input
      value={note}
      onChange={(e) => setNote(e.target.value)}
      placeholder="Description"
      aria-label={`Description pour ${unite.inventory_code}`}
    />
  );

  return (
    <div className="stock__actions">
      {unite.status === "rented" && location && (
        <button
          type="button"
          disabled={envoi}
          onClick={() =>
            executer([
              "confirm_return",
              { p_reservation_id: location.reservation_id },
            ])
          }
        >
          Enregistrer le retour de la réservation
        </button>
      )}

      {unite.status === "cleaning" && (
        <>
          {champNote}
          <button
            type="button"
            disabled={envoi}
            onClick={() =>
              executer([
                "confirm_cleaning",
                {
                  p_product_unit_id: unite.id,
                  p_is_safe: true,
                  p_condition_notes: note.trim() || null,
                },
              ])
            }
          >
            Nettoyé : disponible
          </button>
          <button
            type="button"
            disabled={envoi}
            onClick={() =>
              avecNote(
                "confirm_cleaning",
                { p_product_unit_id: unite.id, p_is_safe: false },
                "p_condition_notes",
              )
            }
          >
            Envoyer en réparation
          </button>
        </>
      )}

      {unite.status === "maintenance" && reparation?.status === "open" && (
        <button
          type="button"
          disabled={envoi}
          onClick={() =>
            executer(["start_maintenance", { p_maintenance_id: reparation.id }])
          }
        >
          Commencer la réparation
        </button>
      )}

      {unite.status === "maintenance" && reparation?.status === "in_progress" && (
        <>
          {champNote}
          <button
            type="button"
            disabled={envoi}
            onClick={() => {
              if (!note.trim())
                return setErreur("La description est obligatoire.");
              // La base repasse par « À nettoyer » : on valide les deux étapes
              executer(
                [
                  "complete_maintenance",
                  {
                    p_maintenance_id: reparation.id,
                    p_resolution_notes: note.trim(),
                    p_safety_check_passed: true,
                  },
                ],
                [
                  "confirm_cleaning",
                  { p_product_unit_id: unite.id, p_is_safe: true },
                ],
              );
            }}
          >
            Réparé et vérifié : disponible
          </button>
        </>
      )}

      {horsService && !reparation && (
        <>
          {champNote}
          <button
            type="button"
            disabled={envoi}
            onClick={() =>
              avecNote(
                "open_maintenance",
                { p_product_unit_id: unite.id, p_intervention_type: "corrective" },
                "p_issue_description",
              )
            }
          >
            Ouvrir une réparation
          </button>
        </>
      )}

      {erreur && (
        <span className="stock__erreur" role="alert">
          {erreur}
        </span>
      )}
    </div>
  );
}
