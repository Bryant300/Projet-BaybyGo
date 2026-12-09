// AGENCE02 : notes de couleur d'un jour du calendrier (ajouter, modifier, supprimer)
import { useState } from "react";
import type { FormEvent } from "react";
import {
  cleJour,
  enregistrerNote,
  supprimerNote,
} from "./donneesTableauDeBord";
import type { NoteCalendrier } from "./donneesTableauDeBord";

const couleursNotes = [
  { valeur: "green", nom: "Vert" },
  { valeur: "blue", nom: "Bleu" },
  { valeur: "yellow", nom: "Jaune" },
  { valeur: "orange", nom: "Orange" },
  { valeur: "purple", nom: "Violet" },
];

interface Props {
  jour: Date;
  notes: NoteCalendrier[];
  onChange: () => void;
  onClose: () => void;
}

export default function NotesDuJour({ jour, notes, onChange, onClose }: Props) {
  const [texte, setTexte] = useState("");
  const [couleur, setCouleur] = useState("blue");
  const [enEdition, setEnEdition] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const titre = jour.toLocaleDateString("fr-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  async function agir(action: () => Promise<void>) {
    setEnvoi(true);
    setErreur("");
    try {
      await action();
      onChange();
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  function annuler() {
    setEnEdition("");
    setTexte("");
    setErreur("");
  }

  function valider(event: FormEvent) {
    event.preventDefault();
    const propre = texte.trim();
    if (!propre) return setErreur("Écrivez le texte de la note.");
    agir(async () => {
      await enregistrerNote(
        { note_date: cleJour(jour), label: propre, color: couleur },
        enEdition || undefined,
      );
      setEnEdition("");
      setTexte("");
    });
  }

  return (
    <section className="notes" aria-label={`Notes du ${titre}`}>
      <header className="notes__entete">
        <h3>Notes · {titre}</h3>
        <button type="button" onClick={onClose}>
          Fermer
        </button>
      </header>

      <ul className="notes__liste">
        {notes.map((n) => (
          <li key={n.id}>
            <span className={`note note--${n.color}`}>{n.label}</span>
            <span className="notes__actions">
              <button
                type="button"
                disabled={envoi}
                onClick={() => {
                  setEnEdition(n.id);
                  setTexte(n.label);
                  setCouleur(n.color);
                  setErreur("");
                }}
              >
                Modifier
              </button>
              <button
                type="button"
                disabled={envoi}
                onClick={() => {
                  if (!window.confirm(`Supprimer la note « ${n.label} » ?`))
                    return;
                  agir(async () => {
                    await supprimerNote(n.id);
                    if (enEdition === n.id) annuler();
                  });
                }}
              >
                Supprimer
              </button>
            </span>
          </li>
        ))}
        {notes.length === 0 && (
          <li className="notes__vide">Aucune note ce jour-là.</li>
        )}
      </ul>

      <form className="notes__form" onSubmit={valider}>
        <input
          value={texte}
          maxLength={60}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Ex. : Sortir les poubelles"
          aria-label="Texte de la note"
        />
        <div className="notes__couleurs" role="radiogroup" aria-label="Couleur">
          {couleursNotes.map((c) => (
            <button
              key={c.valeur}
              type="button"
              role="radio"
              aria-checked={couleur === c.valeur}
              aria-label={c.nom}
              title={c.nom}
              className={`note-pastille note-pastille--${c.valeur}`}
              onClick={() => setCouleur(c.valeur)}
            />
          ))}
        </div>
        <button type="submit" disabled={envoi}>
          {enEdition ? "Enregistrer" : "Ajouter la note"}
        </button>
        {enEdition && (
          <button type="button" onClick={annuler}>
            Annuler
          </button>
        )}
      </form>

      {erreur && (
        <p className="tdb__erreur" role="alert">
          {erreur}
        </p>
      )}
    </section>
  );
}
