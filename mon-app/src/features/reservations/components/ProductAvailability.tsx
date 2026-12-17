import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { readRentalPeriod, toBrusselsInput } from "../../catalogue/rentalPeriod";
import { fetchProductAvailability } from "../../catalogue/services/catalogueService";
import AvailabilityStatus from "./AvailabilityStatus";
import { useAuth } from "../../auth/useAuth";
import ReservationForm from "./ReservationForm";
import "./ProductAvailability.css";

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
  const [params, setParams] = useSearchParams();
  // Le calendrier grise les dates passées ; la validation de readRentalPeriod reste la référence.
  const [now] = useState(() => toBrusselsInput(new Date()));
  const [erreurSaisie, setErreurSaisie] = useState("");
  const [datesModifiees, setDatesModifiees] = useState(false);
  const [reservationFaite, setReservationFaite] = useState<string | null>(null);
  const [actualisation, setActualisation] = useState(0);
  const [resultat, setResultat] = useState<Resultat>();
  const { session } = useAuth();
  const { retrait, retour } = lirePeriode(state?.catalogueSearch, params);
  const periode = readRentalPeriod(retrait, retour);
  function appliquerPeriode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const donnees = new FormData(event.currentTarget);
    const nouveauRetrait = String(donnees.get("retrait") ?? "");
    const nouveauRetour = String(donnees.get("retour") ?? "");
    const verification = readRentalPeriod(nouveauRetrait, nouveauRetour);

    if (verification.status !== "valid") {
      setErreurSaisie(
        verification.status === "invalid"
          ? verification.message
          : "Choisissez une date de retrait et une date de retour.",
      );
      return;
    }

    setErreurSaisie("");
    setDatesModifiees(false);
    if (nouveauRetrait === retrait && nouveauRetour === retour) {
      setResultat(undefined);
      setActualisation((n) => n + 1);
    }
    const suivant = new URLSearchParams(params);
    suivant.set("retrait", nouveauRetrait);
    suivant.set("retour", nouveauRetour);
    setParams(suivant, { replace: true, state });
  }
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
  }, [productId, startAt, endAt, cle, actualisation]);
  // On n'affiche un résultat que s'il correspond au produit et aux dates actuels.
  const resultatCourant = cle && resultat?.cle === cle ? resultat : undefined;

  const erreurPeriode = periode.status === "invalid" ? periode.message : "";

  return (
    <div className="product-availability">
      <form key={`${retrait}/${retour}`} noValidate onSubmit={appliquerPeriode}
        onChange={() => {
          setDatesModifiees(true);
          setErreurSaisie("");
        }}>
        <fieldset>
          <legend>Vérifier la disponibilité</legend>
          <p className="product-availability__hint">Heure de Belgique</p>
          <div className="product-availability__dates">
            <label className="product-availability__date">
              Date et heure de retrait
              <input
                name="retrait"
                type="datetime-local"
                min={now}
                defaultValue={retrait}
              />
            </label>
            <label className="product-availability__date">
              Date et heure de retour
              <input
                name="retour"
                type="datetime-local"
                min={now}
                defaultValue={retour}
              />
            </label>
          </div>
          <button type="submit" className="product-availability__submit">
            Vérifier
          </button>
          {erreurSaisie && (
            <p role="alert" className="product-availability__error">
              {erreurSaisie}
            </p>
          )}
        </fieldset>
      </form>
      {datesModifiees ? <p role="status">Vérifiez les nouvelles dates pour actualiser le stock et le montant.</p> : <AvailabilityStatus
        quantiteDisponible={resultatCourant?.quantite ?? null}
        chargement={cle !== null && !resultatCourant}
        erreur={erreurPeriode || (resultatCourant?.erreur ?? "")}
      />}
      {!datesModifiees && startAt &&
        endAt &&
        ((resultatCourant?.quantite ?? 0) > 0 || reservationFaite === cle) &&
        (session ? (
          <ReservationForm
            key={`${session.user.id}/${cle}`}
            productId={productId}
            startAt={startAt}
            endAt={endAt}
            maxQuantity={resultatCourant?.quantite ?? 0}
            onBooked={() => {
              setReservationFaite(cle);
              setActualisation((n) => n + 1);
            }}
          />
        ) : (
          <p>
            Connectez-vous avec le bouton « Mon compte » pour réserver ces
            dates.
          </p>
        ))}
    </div>
  );
}
export default ProductAvailability;
