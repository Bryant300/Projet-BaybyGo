// SUIVI01 : lecture des clients et de leurs locations (réservé aux admins par la base)
import { getSupabaseClient } from "../../../lib/supabase";

export interface Client {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  created_at: string;
}

export interface LocationClient {
  id: string;
  user_id: string;
  reference: string;
  status: string;
  pickup_at: string;
  return_at: string;
  total_price: number;
  customer_notes: string | null;
  reservation_items: {
    product_units: { products: { name: string } | null } | null;
  }[];
  deposits: { amount: number; status: string }[];
}

function messageErreur(code?: string) {
  if (code === "42501")
    return "Accès refusé : un compte administrateur est nécessaire.";
  if (code === "PGRST202" || code === "42883")
    return "La liste des clients n’existe pas encore : il faut lancer le SQL SUIVI01 sur Supabase.";
  return "La base de données n’a pas répondu correctement.";
}

export async function lireClients() {
  const supabase = await getSupabaseClient();
  if (!supabase)
    throw new Error(
      "Supabase n’est pas configuré : remplissez le fichier .env.local.",
    );
  const [clients, locations] = await Promise.all([
    supabase.rpc("list_customers_for_admin"),
    supabase
      .from("reservations")
      .select(
        "id, user_id, reference, status, pickup_at, return_at, total_price, customer_notes, reservation_items(product_units(products(name))), deposits(amount, status)",
      )
      .order("pickup_at", { ascending: false }),
  ]);
  const erreur = clients.error ?? locations.error;
  if (erreur) throw new Error(messageErreur(erreur.code));
  // Une réservation n'a qu'une caution (champ unique) : Supabase renvoie alors
  // un objet et non une liste. On remet toujours une liste pour l'affichage.
  const lignes = (locations.data ?? []) as unknown as (Omit<
    LocationClient,
    "deposits"
  > & {
    deposits:
      LocationClient["deposits"][number] | LocationClient["deposits"] | null;
  })[];
  return {
    clients: (clients.data ?? []) as Client[],
    locations: lignes.map((l) => ({
      ...l,
      reservation_items: l.reservation_items ?? [],
      deposits: Array.isArray(l.deposits)
        ? l.deposits
        : l.deposits
          ? [l.deposits]
          : [],
    })) as LocationClient[],
  };
}
