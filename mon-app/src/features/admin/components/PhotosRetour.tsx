import { useCallback, useState, type FormEvent } from "react";
import { connexion } from "./operations";
import { useDonneesAgence } from "./useDonneesAgence";

const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export default function PhotosRetour({ reservationId }: { reservationId: string }) {
  const [aperçu, setAperçu] = useState("");
  const lire = useCallback(async () => {
    const client = await connexion();
    const { data, error } = await client.storage.from("return-photos").list(reservationId);
    if (error) throw new Error("Les photos de retour sont indisponibles.");
    return data;
  }, [reservationId]);
  const { donnees, erreur, envoi, enregistrer } = useDonneesAgence(lire);

  function envoyer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulaire = event.currentTarget;
    const photo = new FormData(formulaire).get("photo");
    void enregistrer(async () => {
      if (!(photo instanceof File) || !extensions[photo.type] || !photo.size || photo.size > 5 * 1024 * 1024) {
        throw new Error("Choisissez une image JPEG, PNG ou WebP de 5 Mo maximum.");
      }
      const client = await connexion();
      const chemin = `${reservationId}/${crypto.randomUUID()}.${extensions[photo.type]}`;
      const { error } = await client.storage.from("return-photos").upload(chemin, photo, { upsert: false });
      if (error) throw new Error("L’enregistrement de la photo a échoué.");
      formulaire.reset();
    });
  }

  async function afficher(nom: string) {
    const client = await connexion();
    const { data, error } = await client.storage.from("return-photos").createSignedUrl(`${reservationId}/${nom}`, 60);
    if (error) throw new Error("Impossible de consulter cette photo.");
    setAperçu(data.signedUrl);
  }

  return (
    <div className="operations__bloc">
      <h3>Photos du retour</h3>
      <form className="operations__ligne" onSubmit={envoyer}>
        <label>Matériel uniquement · JPEG, PNG ou WebP, 5 Mo maximum
          <input type="file" name="photo" required accept="image/jpeg,image/png,image/webp" />
        </label>
        <button disabled={envoi}>Enregistrer la photo</button>
      </form>
      {erreur && <p role="alert">{erreur}</p>}
      <div className="operations__ligne">
        {donnees?.map((photo, index) => (
          <button type="button" key={photo.name} disabled={envoi}
            onClick={() => enregistrer(() => afficher(photo.name))}>
            Voir la photo {index + 1}
          </button>
        ))}
        {aperçu && <button type="button" onClick={() => setAperçu("")}>Fermer la photo</button>}
      </div>
      {aperçu && <img src={aperçu} alt="État du matériel au retour de la location" />}
    </div>
  );
}
