import { useState, type FormEvent } from "react";
import NavigationAdmin from "./NavigationAdmin";
import { connexion, horaire, montant, verifierErreur } from "./operations";
import { useDonneesAgence } from "./useDonneesAgence";
import "./TableauDeBord.css";
import "./Operations.css";

async function lirePromotions() {
  const client = await connexion();
  const { data, error } = await client.from("promotion_codes")
    .select("code,discount_percent,discount_eur,valid_from,valid_until,is_active")
    .order("created_at", { ascending: false });
  verifierErreur(error);
  return data ?? [];
}

export default function GestionPromotions() {
  const [unite, setUnite] = useState("%");
  const { donnees, erreur, envoi, enregistrer, actualiser } = useDonneesAgence(lirePromotions);

  function creer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulaire = event.currentTarget;
    const champs = new FormData(formulaire);
    const code = String(champs.get("code")).trim().toUpperCase();
    const remise = Number(champs.get("remise"));
    const debut = String(champs.get("debut"));
    const fin = String(champs.get("fin"));
    void enregistrer(async () => {
      if (!code) throw new Error("Saisissez le code de la promotion.");
      if (debut && fin && debut >= fin) throw new Error("La fin doit être postérieure au début.");
      const client = await connexion();
      const { error } = await client.from("promotion_codes").insert({
        code,
        discount_percent: unite === "%" ? remise : null,
        discount_eur: unite === "€" ? remise : null,
        valid_from: debut ? new Date(debut).toISOString() : null,
        valid_until: fin ? new Date(fin).toISOString() : null,
      });
      verifierErreur(error);
      formulaire.reset();
      setUnite("%");
    });
  }

  async function activer(code: string, actif: boolean) {
    const client = await connexion();
    const { error } = await client.from("promotion_codes")
      .update({ is_active: actif }).eq("code", code).eq("is_active", !actif).select("code").single();
    verifierErreur(error);
  }

  return (
    <div className="tdb operations">
      <NavigationAdmin />
      <h1 className="tdb__titre-serif">Codes promotionnels</h1>
      <form className="tdb__carte" onSubmit={creer}>
        <h2>Nouvelle promotion</h2>
        <div className="operations__ligne">
          <label>Code<input name="code" required /></label>
          <label>Type de remise
            <select value={unite} onChange={(event) => setUnite(event.target.value)}>
              <option value="%">Pourcentage</option>
              <option value="€">Montant fixe</option>
            </select>
          </label>
          <label>Remise ({unite})
            <input name="remise" type="number" step="0.01" min="0.01" max={unite === "%" ? "100" : "99999999.99"} required />
          </label>
          <label>Début facultatif<input type="datetime-local" name="debut" /></label>
          <label>Fin facultative<input type="datetime-local" name="fin" /></label>
          <button disabled={envoi}>Créer le code</button>
        </div>
      </form>
      {erreur && <p role="alert">{erreur} <button type="button" onClick={actualiser}>Actualiser</button></p>}
      {!donnees && !erreur && <p role="status">Chargement des promotions…</p>}
      {donnees?.length === 0 && <p>Il n’y a pas encore de code promotionnel.</p>}
      {donnees?.map((promo) => (
        <article className="tdb__carte" key={promo.code}>
          <h2>{promo.code} · {promo.discount_percent ? `${promo.discount_percent} %` : montant.format(promo.discount_eur)}</h2>
          <p>{promo.valid_from ? `Du ${horaire(promo.valid_from)}` : "Sans date de début"}
            {promo.valid_until ? ` au ${horaire(promo.valid_until)}` : " · sans date de fin"}</p>
          <button type="button" disabled={envoi} onClick={() => enregistrer(() => activer(promo.code, !promo.is_active))}>
            {promo.is_active ? "Désactiver" : "Activer"} {promo.code}
          </button>
        </article>
      ))}
    </div>
  );
}
