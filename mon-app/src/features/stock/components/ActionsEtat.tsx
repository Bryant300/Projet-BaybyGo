// STOCK02 + STOCK04 : faire avancer l'état d'un exemplaire
import { useState } from "react";
import type { FormEvent } from "react";
import { getSupabaseClient } from "../../../lib/supabase";

export interface Unite {
  id: string;
  inventory_code: string;
  status: string;
  maintenance_records: {
    id: string;
    status: string;
    issue_description: string;
  }[];
  reservation_items: {
    reservation_id: string;
    status: string;
    end_at: string;
  }[];
}

interface Props {
  unite: Unite;
  onChange: () => Promise<void>;
}

export default function ActionsEtat({ unite, onChange }: Props) {
  const [note, setNote] = useState("");
  // La description ne se déplie qu'après un clic sur « Abîmé » ou « Réparé »
  const [saisie, setSaisie] = useState<"" | "abime" | "repare" | "retire">("");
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
          throw new Error(
            "Accès refusé : un compte administrateur est nécessaire.",
          );
        // P0001 = refus expliqué par la base (message en français)
        if (error?.code === "P0001") throw new Error(error.message);
        if (error)
          throw new Error("La base de données n’a pas répondu correctement.");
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

  function ouvrir(type: "" | "abime" | "repare" | "retire") {
    setSaisie(type);
    setErreur("");
  }

  // Réservations à venir sur cet exemplaire (pas encore commencées)
  const reservations = unite.reservation_items.filter(
    (r) =>
      (r.status === "pending" || r.status === "confirmed") &&
      new Date(r.end_at) > new Date(),
  ).length;

  function valider(event: FormEvent) {
    event.preventDefault();
    const texte = note.trim();

    // STOCK04 : retrait définitif du stock louable, motif obligatoire
    if (saisie === "retire") {
      if (!texte) return setErreur("Indiquez le motif du retrait.");
      if (
        reservations > 0 &&
        !window.confirm(
          `Attention : ${unite.inventory_code} a ${reservations} réservation(s) à venir. Le retirer quand même du stock ?`,
        )
      )
        return;
      return executer([
        "retire_product_unit",
        {
          p_product_unit_id: unite.id,
          p_reason: texte,
          p_confirm: reservations > 0,
        },
      ]);
    }

    if (saisie === "repare" && reparation) {
      // La base impose : commencer, terminer, puis valider la propreté
      const appels: [string, object][] = [
        [
          "complete_maintenance",
          {
            p_maintenance_id: reparation.id,
            // Texte facultatif pour l'admin, obligatoire pour la base
            p_resolution_notes: texte || "Réparé",
            p_safety_check_passed: true,
          },
        ],
        ["confirm_cleaning", { p_product_unit_id: unite.id, p_is_safe: true }],
      ];
      if (reparation.status === "open")
        appels.unshift([
          "start_maintenance",
          { p_maintenance_id: reparation.id },
        ]);
      return executer(...appels);
    }

    if (!texte) return setErreur("Décrivez le problème.");

    // STOCK01 : prévenir avant de retirer un exemplaire déjà réservé
    if (
      reservations > 0 &&
      !window.confirm(
        `Attention : ${unite.inventory_code} a ${reservations} réservation(s) à venir. Le retirer quand même du stock ?`,
      )
    )
      return;

    executer(
      unite.status === "cleaning"
        ? [
            "confirm_cleaning",
            {
              p_product_unit_id: unite.id,
              p_is_safe: false,
              p_condition_notes: texte,
            },
          ]
        : [
            "open_maintenance",
            {
              p_product_unit_id: unite.id,
              p_intervention_type: "corrective",
              p_issue_description: texte,
            },
          ],
    );
  }

  function bouton(texte: string, action: () => void) {
    return (
      <button type="button" disabled={envoi} onClick={action}>
        {texte}
      </button>
    );
  }

  return (
    <div
      className={
        saisie ? "stock__actions stock__actions--ouvert" : "stock__actions"
      }
    >
      {saisie ? (
        <form className="stock__saisie" onSubmit={valider}>
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              saisie === "abime"
                ? "Quel est le problème ?"
                : saisie === "retire"
                  ? "Motif du retrait (cassé, perdu, volé…)"
                  : "Réparation effectuée (facultatif)"
            }
            aria-label={`Description pour ${unite.inventory_code}`}
          />
          <button type="submit" disabled={envoi}>
            Valider
          </button>
          {bouton("Annuler", () => ouvrir(""))}
        </form>
      ) : (
        <>
          {unite.status === "rented" &&
            location &&
            bouton("Retour reçu", () =>
              executer([
                "confirm_return",
                { p_reservation_id: location.reservation_id },
              ]),
            )}

          {unite.status === "cleaning" &&
            bouton("Nettoyé", () =>
              executer([
                "confirm_cleaning",
                { p_product_unit_id: unite.id, p_is_safe: true },
              ]),
            )}

          {(unite.status === "available" || unite.status === "cleaning") &&
            bouton("Abîmé", () => ouvrir("abime"))}

          {horsService &&
            reparation &&
            bouton("Réparé", () => ouvrir("repare"))}

          {horsService &&
            !reparation &&
            bouton("À réparer", () => ouvrir("abime"))}

          {/* STOCK04 : sortir l'exemplaire du stock louable, ou l'y remettre */}
          {unite.status !== "rented" &&
            unite.status !== "retired" &&
            bouton("Retirer", () => ouvrir("retire"))}

          {unite.status === "retired" &&
            bouton("Remettre en stock", () =>
              executer([
                "restore_product_unit",
                { p_product_unit_id: unite.id },
              ]),
            )}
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
