import { useEffect, useState } from "react";

export function useDonneesAgence<T>(lire: () => Promise<T>) {
  const [donnees, setDonnees] = useState<T>();
  const [erreur, setErreur] = useState("");
  const [version, setVersion] = useState(0);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let active = true;
    lire().then((resultat) => {
      if (active) {
        setDonnees(resultat);
        setErreur("");
      }
    }).catch((raison: Error) => {
      if (active) setErreur(raison.message);
    });
    return () => { active = false; };
  }, [lire, version]);

  function actualiser() {
    setVersion((valeur) => valeur + 1);
  }

  async function enregistrer(action: () => Promise<void>) {
    setEnvoi(true);
    setErreur("");
    try {
      await action();
      actualiser();
    } catch (raison) {
      setErreur((raison as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return { donnees, erreur, envoi, enregistrer, actualiser };
}
