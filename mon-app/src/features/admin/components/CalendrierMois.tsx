// AGENCE02 : calendrier du mois (retraits, retours et niveau d'occupation de chaque jour)
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  cleJour,
  lireMouvements,
  lireNotes,
  minuit,
} from "./donneesTableauDeBord";
import type { NoteCalendrier } from "./donneesTableauDeBord";
import NotesDuJour from "./NotesDuJour";

type Niveau = "faible" | "moyenne" | "forte";

// Nombre de mouvements du jour (retraits + retours) : 0-2 faible, 3-4 moyenne, 5 et plus forte
function niveau(mouvements: number): Niveau {
  if (mouvements >= 5) return "forte";
  if (mouvements >= 3) return "moyenne";
  return "faible";
}

const joursSemaine = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

export default function CalendrierMois() {
  const [aujourdhui] = useState(() => new Date());
  const [mois, setMois] = useState(
    () => new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1),
  );
  const [retraits, setRetraits] = useState<Record<string, number>>({});
  const [retours, setRetours] = useState<Record<string, number>>({});
  const [erreur, setErreur] = useState("");
  // Notes de couleur ajoutées à la main par l'équipe
  const [notes, setNotes] = useState<NoteCalendrier[]>([]);
  const [erreurNotes, setErreurNotes] = useState("");
  const [versionNotes, setVersionNotes] = useState(0);
  // Jour dont le panneau de notes est ouvert (clé AAAA-MM-JJ)
  const [jourOuvert, setJourOuvert] = useState("");

  // Grille de semaines complètes (lundi au dimanche) qui contient le mois
  const decalage = (mois.getDay() + 6) % 7;
  const nbJours = new Date(
    mois.getFullYear(),
    mois.getMonth() + 1,
    0,
  ).getDate();
  const nbSemaines = Math.ceil((decalage + nbJours) / 7);
  const debut = minuit(-decalage, mois);
  const fin = minuit(nbSemaines * 7, debut);
  const debutCle = debut.getTime();
  const finCle = fin.getTime();

  useEffect(() => {
    let annule = false;
    lireMouvements(new Date(debutCle), new Date(finCle))
      .then((m) => {
        if (annule) return;
        const compter = (dates: string[]) => {
          const parJour: Record<string, number> = {};
          for (const d of dates) {
            const cle = cleJour(new Date(d));
            parJour[cle] = (parJour[cle] ?? 0) + 1;
          }
          return parJour;
        };
        setRetraits(compter(m.retraits));
        setRetours(compter(m.retours));
        setErreur("");
      })
      .catch((e: Error) => !annule && setErreur(e.message));
    return () => {
      annule = true;
    };
  }, [debutCle, finCle]);

  useEffect(() => {
    let annule = false;
    lireNotes(new Date(debutCle), new Date(finCle))
      .then((n) => {
        if (annule) return;
        setNotes(n);
        setErreurNotes("");
      })
      .catch((e: Error) => !annule && setErreurNotes(e.message));
    return () => {
      annule = true;
    };
  }, [debutCle, finCle, versionNotes]);

  const titre = mois
    .toLocaleDateString("fr-BE", { month: "long", year: "numeric" })
    .replace(/^./, (c) => c.toUpperCase());
  const moisCourant =
    mois.getFullYear() === aujourdhui.getFullYear() &&
    mois.getMonth() === aujourdhui.getMonth();
  const decalerMois = (n: number) =>
    setMois(new Date(mois.getFullYear(), mois.getMonth() + n, 1));

  const cases = Array.from({ length: nbSemaines * 7 }, (_, i) =>
    minuit(i, debut),
  );

  return (
    <section className="tdb__carte calendrier">
      <header className="calendrier__entete">
        <div>
          <p className="tdb__surtitre">Agence · Planning</p>
          <h2 className="tdb__titre-serif">{titre}</h2>
        </div>
        <div
          className="calendrier__navigation"
          role="group"
          aria-label="Changer de mois"
        >
          <button
            type="button"
            onClick={() => decalerMois(-1)}
            aria-label="Mois précédent"
          >
            &lt;
          </button>
          <button
            type="button"
            disabled={moisCourant}
            onClick={() =>
              setMois(
                new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1),
              )
            }
          >
            Aujourd’hui
          </button>
          <button
            type="button"
            onClick={() => decalerMois(1)}
            aria-label="Mois suivant"
          >
            &gt;
          </button>
        </div>
      </header>

      <ul className="calendrier__legende">
        <li className="pastille pastille--faible">Faible occupation</li>
        <li className="pastille pastille--moyenne">Occupation moyenne</li>
        <li className="pastille pastille--forte">Forte occupation</li>
      </ul>

      {erreur && (
        <p className="tdb__erreur" role="alert">
          {erreur}
        </p>
      )}
      <p className="calendrier__aide">
        Choisissez un jour pour consulter les créneaux ou gérer ses notes.
      </p>

      <div className="calendrier__grille">
        {joursSemaine.map((j) => (
          <span className="calendrier__jour-semaine" key={j}>
            {j}
          </span>
        ))}
        {cases.map((d) => {
          const cle = cleJour(d);
          const nbRetraits = retraits[cle] ?? 0;
          const nbRetours = retours[cle] ?? 0;
          const n = niveau(nbRetraits + nbRetours);
          const dansLeMois = d.getMonth() === mois.getMonth();
          const notesDuJour = notes.filter((note) => note.note_date === cle);
          const classes = [
            jourOuvert === cle && "calendrier__case--ouverte",
            "calendrier__case",
            !dansLeMois && "calendrier__case--hors",
            cle === cleJour(aujourdhui) && "calendrier__case--aujourdhui",
            n === "forte" && "calendrier__case--forte",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <div
              key={cle}
              className={classes}
              role="button"
              tabIndex={0}
              onClick={() => setJourOuvert(jourOuvert === cle ? "" : cle)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setJourOuvert(jourOuvert === cle ? "" : cle);
                }
              }}
              aria-label={`${d.toLocaleDateString("fr-BE", { day: "numeric", month: "long" })} : ${nbRetraits} retrait(s), ${nbRetours} retour(s), ${notesDuJour.length} note(s)`}
            >
              <span className="calendrier__numero">
                {d.getDate()}
                <i className={`calendrier__point calendrier__point--${n}`} />
              </span>
              {n === "forte" && (
                <span className="calendrier__puce calendrier__puce--forte">
                  Forte <span className="calendrier__libelle">occupation</span>
                </span>
              )}
              {nbRetraits > 0 && (
                <span className="calendrier__puce calendrier__puce--retrait">
                  <span className="calendrier__libelle">Retrait · </span>
                  <span className="calendrier__fleche">↗</span>
                  {nbRetraits}
                </span>
              )}
              {notesDuJour.slice(0, 2).map((note) => (
                <span key={note.id} className={`note note--${note.color}`}>
                  {note.label}
                </span>
              ))}
              {notesDuJour.length > 2 && (
                <span className="calendrier__plus">
                  +{notesDuJour.length - 2}
                </span>
              )}
              {nbRetours > 0 && (
                <span className="calendrier__puce calendrier__puce--retour">
                  <span className="calendrier__libelle">Retour · </span>
                  <span className="calendrier__fleche">↙</span>
                  {nbRetours}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {erreurNotes && (
        <p className="tdb__erreur" role="alert">
          {erreurNotes}
        </p>
      )}

      {jourOuvert && (
        <Link className="tdb__bouton" to={`/admin/reservations?jour=${jourOuvert}`}>
          Voir les départs et retours du {new Date(jourOuvert + "T12:00").toLocaleDateString("fr-BE")}
        </Link>
      )}
      {jourOuvert && (
        <NotesDuJour
          key={jourOuvert}
          jour={cases.find((d) => cleJour(d) === jourOuvert) ?? aujourdhui}
          notes={notes.filter((n) => n.note_date === jourOuvert)}
          onChange={() => setVersionNotes((v) => v + 1)}
          onClose={() => setJourOuvert("")}
        />
      )}
    </section>
  );
}
