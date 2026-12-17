import { getSupabaseClient } from "../../../lib/supabase";

export async function connexion() {
  const client = await getSupabaseClient();
  if (!client) throw new Error("Connexion à l’agence indisponible.");
  return client;
}

// Messages historiques du schéma, rédigés sans accents : affichés en français correct à l’agence.
const messagesBase: [RegExp, string][] = [
  [/trop anticipee/, "Le retrait n’est possible qu’à partir de l’heure prévue dans la réservation."],
  [/periode de location est depassee/, "La période de location est dépassée : modifiez ou annulez la réservation."],
  [/encore en location/, "Un article est encore en location chez une autre famille."],
  [/ne sont pas prets/, "Un ou plusieurs articles ne sont pas prêts (nettoyage ou maintenance)."],
  [/caution doit avoir ete recue/, "La caution doit d’abord être marquée comme reçue."],
  [/caution doit etre en attente/, "La caution n’est plus en attente de réception."],
  [/reservation doit etre confirmee/, "La réservation doit être confirmée pour cette opération."],
  [/reservation doit etre en cours/, "La location doit être en cours pour cette opération."],
  [/demande doit etre en attente/, "Cette demande a déjà été traitée. Actualisez la liste."],
  [/ne peut pas etre prolongee/, "Cette réservation ne peut pas être prolongée."],
];

export function verifierErreur(error: { code?: string; message: string } | null) {
  if (!error) return;
  const connu = messagesBase.find(([motif]) => motif.test(error.message));
  if (connu) throw new Error(connu[1]);
  if (error.code === "42501") throw new Error("Vous n’avez pas accès à cette opération.");
  if (error.code === "23505") throw new Error("Cette référence existe déjà.");
  if (error.code === "23514") throw new Error("Vérifiez les dates et les montants saisis.");
  if (error.code === "P0001") throw new Error(error.message);
  throw new Error("L’agence ne répond pas. Vérifiez votre connexion et réessayez.");
}

export async function appeler(fonction: string, parametres: Record<string, unknown>) {
  const client = await connexion();
  const { error } = await client.rpc(fonction, parametres);
  verifierErreur(error);
}

// COM01 : la famille est prévenue de la décision. La base vérifie le rôle admin et fournit l'adresse.
// L'envoi ne bloque jamais la décision, déjà enregistrée.
export async function deciderProlongation(fonction: "approve_extension" | "reject_extension", parametres: Record<string, unknown>) {
  await appeler(fonction, parametres);
  void connexion()
    .then((client) => client.functions.invoke("reservation-emails", {
      body: { kind: "extension", extensionId: parametres.p_extension_id },
    }))
    .catch(() => undefined);
}

export const montant = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });

export function horaire(iso: string) {
  return new Date(iso).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
}

export const statuts = {
  pending: "En attente",
  confirmed: "Confirmée",
  in_progress: "En cours",
  completed: "Terminée",
  cancelled: "Annulée",
};

export const incidents = {
  delay: "Retard",
  damage: "Casse",
  loss: "Perte",
};

export interface Location {
  id: string;
  reference: string;
  status: keyof typeof statuts;
  pickup_at: string;
  return_at: string;
  actual_return_at: string | null;
  total_price: number;
  customer_notes: string | null;
  profiles: { first_name: string | null; last_name: string | null } | null;
  reservation_items: {
    product_units: { inventory_code: string; products: { name: string } | null } | null;
  }[];
  deposits: {
    id: string;
    status: "pending" | "held" | "settled" | "cancelled";
    amount: number;
    retained_amount: number;
    refunded_amount: number;
    retention_reason: string | null;
  } | null;
  rental_extensions: {
    id: string;
    status: string;
    new_return_at: string;
    additional_amount: number;
  }[];
  rental_incidents: {
    id: string;
    kind: keyof typeof incidents;
    description: string;
    simulated_penalty: number;
  }[];
}

export async function lireLocations() {
  const client = await connexion();
  const reservations: Location[] = [];
  const taille = 200;
  for (;;) {
    const { data, error } = await client.from("reservations").select(`
      id, reference, status, pickup_at, return_at, actual_return_at, total_price, customer_notes,
      profiles(first_name,last_name),
      reservation_items(product_units(inventory_code,products(name))),
      deposits(id,status,amount,retained_amount,refunded_amount,retention_reason),
      rental_extensions(id,status,new_return_at,additional_amount),
      rental_incidents(id,kind,description,simulated_penalty)
    `).order("pickup_at", { ascending: false }).order("id")
      .range(reservations.length, reservations.length + taille - 1);
    verifierErreur(error);
    if (!data?.length) break;
    reservations.push(...(data as unknown as Location[]));
    if (data.length < taille) break;
  }
  return reservations;
}

export function nomFamille(location: Location) {
  return [location.profiles?.first_name, location.profiles?.last_name].filter(Boolean).join(" ") || "Famille sans nom";
}

export function articles(location: Location) {
  return location.reservation_items.map(({ product_units: unite }) =>
    [unite?.products?.name, unite?.inventory_code].filter(Boolean).join(" · "),
  ).join(", ");
}
