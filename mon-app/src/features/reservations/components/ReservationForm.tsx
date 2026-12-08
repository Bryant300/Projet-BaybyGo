import { useId, useState } from "react";
import type { FormEvent } from "react";
import { validateDates } from "../utils/validationDates";

type DemandeReservation = {
  articleId: string;
  dateRetrait: string;
  dateRetour: string;
  quantite: number;
};
type ReservationFormProps = {
  articleId: string;
  nomArticle: string;
  quantiteDisponible: number;
  dateRetrait: string;
  dateRetour: string;
  onReservation: (demande: DemandeReservation) => void;
};
function ReservationForm({
  articleId,
  nomArticle,
  quantiteDisponible,
  dateRetrait,
  dateRetour,
  onReservation,
}: ReservationFormProps) {
  const [quantite, setQuantite] = useState("1");
  const [message, setMessage] = useState("");
  const quantiteId = useId();

  function verifierQuantite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const erreurDates = validateDates(dateRetrait, dateRetour);

    if (erreurDates !== "") {
      setMessage(erreurDates);
      return;
    }
    if (quantiteDisponible <= 0) {
      setMessage("Aucun exemplaire disponible pour ces dates.");
      return;
    }
    if (quantite.trim() === "") {
      setMessage("Choisissez une quantité.");
      return;
    }

    const quantiteNombre = Number(quantite);

    if (!Number.isInteger(quantiteNombre) || quantiteNombre < 1) {
      setMessage("Choisissez une quantité entière supérieure ou égale à 1.");
      return;
    }
    if (quantiteNombre > quantiteDisponible) {
      setMessage(
        `Vous pouvez réserver au maximum ${quantiteDisponible} exemplaire(s) pour ces dates.`,
      );
      return;
    }
    const demandeReservation = {
      articleId,
      dateRetrait,
      dateRetour,
      quantite: quantiteNombre,
    };

    onReservation(demandeReservation);

    setMessage(
      "Demande valide, prête à être envoyée. Rien n’a encore été enregistré.",
    );
  }
  return (
    <form onSubmit={verifierQuantite}>
      <h2>Réserver du matériel</h2>
      <p>Article : {nomArticle}</p>
      <p>Date de retrait : {dateRetrait}</p>
      <p>Date de retour : {dateRetour}</p>
      <label htmlFor={quantiteId}>Quantité souhaitée</label>
      <input
        id={quantiteId}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={quantite}
        onChange={(event) => {
          const valeur = event.target.value;

          if (/^[0-9]*$/.test(valeur)) {
            setQuantite(valeur);
            setMessage("");
          }
        }}
      />
      <button type="submit">Vérifier la quantité</button>

      <p aria-live="polite">{message}</p>
    </form>
  );
}

export default ReservationForm;
