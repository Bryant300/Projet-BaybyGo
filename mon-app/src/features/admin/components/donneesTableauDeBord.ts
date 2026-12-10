// AGENCE02 : lecture des données du tableau de bord (réservations, exemplaires, prolongations)
import { getSupabaseClient } from "../../../lib/supabase";

export interface Reservation {
  id: string;
  reference: string;
  status: string;
  pickup_at: string;
  return_at: string;
  created_at: string;
  total_price: number;
  profiles: { first_name: string | null; last_name: string | null } | null;
  reservation_items: {
    product_units: { products: { name: string } | null } | null;
  }[];
}

export interface Exemplaire {
  id: string;
  status: string;
  products: { name: string } | null;
}

export interface Donnees {
  reservations: Reservation[];
  exemplaires: Exemplaire[];
  prolongations: number;
}

// Minuit (heure locale) du jour situé `decalage` jours après `depuis`
export function minuit(decalage: number, depuis: Date) {
  const d = new Date(depuis);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + decalage);
  return d;
}

// Clé AAAA-MM-JJ d'un jour, pour regrouper les réservations par jour
export function cleJour(d: Date) {
  const deuxChiffres = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

async function client() {
  const supabase = await getSupabaseClient();
  if (!supabase)
    throw new Error(
      "Supabase n’est pas configuré : remplissez le fichier .env.local.",
    );
  return supabase;
}

function messageErreur(code?: string) {
  return code === "42501"
    ? "Accès refusé : un compte administrateur est nécessaire."
    : "La base de données n’a pas répondu correctement.";
}

export async function lireDonnees(): Promise<Donnees> {
  const supabase = await client();
  // Réservations non annulées qui ne sont pas terminées depuis plus de 45 jours
  const depuis = minuit(-45, new Date()).toISOString();
  const [reservations, exemplaires, prolongations] = await Promise.all([
    supabase
      .from("reservations")
      .select(
        "id, reference, status, pickup_at, return_at, created_at, total_price, profiles(first_name, last_name), reservation_items(product_units(products(name)))",
      )
      .neq("status", "cancelled")
      .gte("return_at", depuis)
      .order("created_at", { ascending: false }),
    supabase.from("product_units").select("id, status, products(name)"),
    supabase.from("rental_extensions").select("id").eq("status", "pending"),
  ]);
  const erreur = reservations.error ?? exemplaires.error ?? prolongations.error;
  if (erreur) throw new Error(messageErreur(erreur.code));
  return {
    reservations: reservations.data as unknown as Reservation[],
    exemplaires: exemplaires.data as unknown as Exemplaire[],
    prolongations: prolongations.data?.length ?? 0,
  };
}

// Retraits et retours (dates) entre deux jours, pour le calendrier du mois
export async function lireMouvements(debut: Date, fin: Date) {
  const supabase = await client();
  const demander = (colonne: "pickup_at" | "return_at") =>
    supabase
      .from("reservations")
      .select(colonne)
      .neq("status", "cancelled")
      .gte(colonne, debut.toISOString())
      .lt(colonne, fin.toISOString());
  const [retraits, retours] = await Promise.all([
    demander("pickup_at"),
    demander("return_at"),
  ]);
  const erreur = retraits.error ?? retours.error;
  if (erreur) throw new Error(messageErreur(erreur.code));
  return {
    retraits: (retraits.data as unknown as { pickup_at: string }[]).map(
      (r) => r.pickup_at,
    ),
    retours: (retours.data as unknown as { return_at: string }[]).map(
      (r) => r.return_at,
    ),
  };
}

// Notes de couleur du calendrier (table calendar_notes, réservée aux admins)
export interface NoteCalendrier {
  id: string;
  note_date: string;
  label: string;
  color: string;
}

function messageErreurNotes(code?: string) {
  if (code === "PGRST205" || code === "42P01")
    return "La table des notes n’existe pas encore : il faut lancer le SQL AGENCE02 sur Supabase.";
  if (code === "23514")
    return "Texte (60 caractères maximum) ou couleur invalide.";
  return messageErreur(code);
}

export async function lireNotes(debut: Date, fin: Date) {
  const supabase = await client();
  const { data, error } = await supabase
    .from("calendar_notes")
    .select("id, note_date, label, color")
    .eq("is_active", true)
    .gte("note_date", cleJour(debut))
    .lt("note_date", cleJour(fin))
    .order("created_at");
  if (error) throw new Error(messageErreurNotes(error.code));
  return data as NoteCalendrier[];
}

// Ajoute une note, ou modifie celle dont on donne l'identifiant
export async function enregistrerNote(
  valeurs: { note_date: string; label: string; color: string },
  id?: string,
) {
  const supabase = await client();
  const { error } = id
    ? await supabase.from("calendar_notes").update(valeurs).eq("id", id)
    : await supabase.from("calendar_notes").insert(valeurs);
  if (error) throw new Error(messageErreurNotes(error.code));
}

// Pas de vraie suppression (la base l'interdit) : la note est désactivée et n'apparaît plus
export async function supprimerNote(id: string) {
  const supabase = await client();
  const { error } = await supabase
    .from("calendar_notes")
    .update({ is_active: false })
    .eq("id", id);
  if (error) throw new Error(messageErreurNotes(error.code));
}
