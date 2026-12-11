import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { readRentalPeriod } from "../../catalogue/rentalPeriod";
import { fetchProductAvailability } from "../../catalogue/services/catalogueService";
import AvailabilityStatus from "./AvailabilityStatus";

type ProductAvailabilityProps = {
  productId: string;
};
type Resultat = {
  cle: string;
  quantite: number | null;
  erreur: string;
};
// Les dates viennent du catalogue (état de navigation) ou de l'adresse de la fiche.
// Les dates de l'adresse passent en premier, sinon on reprend celles du catalogue.
function lirePeriode(catalogueSearch: unknown, params: URLSearchParams) {
  const retraitUrl = params.get("retrait");
  const retourUrl = params.get("retour");
  if (retraitUrl || retourUrl) {
    return { retrait: retraitUrl ?? "", retour: retourUrl ?? "" };
  }
  const source = new URLSearchParams(
    typeof catalogueSearch === "string" ? catalogueSearch : "",
  );
  return {
    retrait: source.get("retrait") ?? "",
    retour: source.get("retour") ?? "",
  };
}
function ProductAvailability({ productId }: ProductAvailabilityProps) {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const [resultat, setResultat] = useState<Resultat>();

  const { retrait, retour } = lirePeriode(state?.catalogueSearch, params);
  const periode = readRentalPeriod(retrait, retour);
  const startAt = periode.status === "valid" ? periode.startAt : null;
  const endAt = periode.status === "valid" ? periode.endAt : null;
  const cle = startAt && endAt ? `${productId}/${startAt}/${endAt}` : null;

  useEffect(() => {
    if (!startAt || !endAt || !cle) return;

    const requete = new AbortController();
    fetchProductAvailability(startAt, endAt, requete.signal).then(
      (stock) => {
        if (!requete.signal.aborted) {
          // Un produit absent du résultat n'a aucun exemplaire disponible.
          setResultat({ cle, quantite: stock.get(productId) ?? 0, erreur: "" });
        }
      },
      () => {
        if (!requete.signal.aborted) {
          setResultat({
            cle,
            quantite: null,
            erreur: "Impossible de vérifier la disponibilité. Réessayez.",
          });
        }
      },
    );
    return () => requete.abort();
  }, [productId, startAt, endAt, cle]);

  // On n'affiche un résultat que s'il correspond au produit et aux dates actuels.
  const resultatCourant = cle && resultat?.cle === cle ? resultat : undefined;

  const erreurPeriode = periode.status === "invalid" ? periode.message : "";

  return (
    <AvailabilityStatus
      quantiteDisponible={resultatCourant?.quantite ?? null}
      chargement={cle !== null && !resultatCourant}
      erreur={erreurPeriode || (resultatCourant?.erreur ?? "")}
    />
  );
}
export default ProductAvailability;
