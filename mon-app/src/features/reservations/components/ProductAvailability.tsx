import { useLocation, useSearchParams } from "react-router-dom";
import { readRentalPeriod } from "../../catalogue/rentalPeriod";

type ProductAvailabilityProps = {
  productId: string;
};

// Les dates viennent du catalogue (état de navigation) ou de l'adresse de la fiche.
function lirePeriode(catalogueSearch: unknown, params: URLSearchParams) {
  const source =
    typeof catalogueSearch === "string"
      ? new URLSearchParams(catalogueSearch)
      : params;
  return {
    retrait: source.get("retrait") ?? "",
    retour: source.get("retour") ?? "",
  };
}

function ProductAvailability({ productId }: ProductAvailabilityProps) {
  const { state } = useLocation();
  const [params] = useSearchParams();

  const { retrait, retour } = lirePeriode(state?.catalogueSearch, params);
  const periode = readRentalPeriod(retrait, retour);

  if (periode.status === "invalid") {
    return <p role="alert">{periode.message}</p>;
  }
  if (periode.status !== "valid") {
    return <p>Choisissez vos dates dans le catalogue pour vérifier la disponibilité.</p>;
  }

  // Affichage provisoire, remplacé à l'étape 2b.
  return (
    <p>
      Produit {productId} : du {periode.startAt} au {periode.endAt}
    </p>
  );
}

export default ProductAvailability;