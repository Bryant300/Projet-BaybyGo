import { getSupabaseClient } from "../../../lib/supabase";

// Types RESA05 (modification / annulation côté client)
export type ReservationStatus = "confirmed" | "cancelled" | "modified";

export interface ReservationItem {
  id: string;
  name: string;
  image?: string;
  pricePerDay: number;
  quantity: number;
  sanitized?: boolean;
}

export interface Reservation {
  id: string;
  reference: string;
  status: ReservationStatus;
  pickupDate: string; // ex. "2026-12-05"
  pickupWindow: string; // ex. "10h00 – 18h30"
  returnDate: string; // ex. "2026-12-12"
  returnWindow: string; // ex. "avant 18h30"
  pickupLocation: string; // ex. "Boutique & Atelier Ixelles, Rue du Page 42, 1050 Bruxelles"
  items: ReservationItem[];
  depositAmount: number;
  paymentMethod?: string;
  cancellationReason?: string;
}

export interface UpdateReservationInput {
  pickupDate: string;
  returnDate: string;
  pickupWindow?: string;
  returnWindow?: string;
}

// Création de réservation (Supabase)
export type BookingRequest = {
  startAt: string;
  endAt: string;
  productId: string;
  quantity: number;
  termsAccepted: boolean;
  customerNotes: string;
};

export type CreatedBooking = {
  reservationId: string;
  reference: string;
  rentalDays: number;
  totalPrice: number;
};

// Réponse de la fonction SQL create_booking (noms en snake_case).
interface BookingRow {
  reservation_id: string;
  reference: string;
  rental_days: number;
  total_price: number | string;
}

// Traduit les messages d'erreur de la base en messages lisibles pour la famille.
function toMessage(message: string) {
  if (message.includes("Connexion obligatoire")) {
    return "Connectez-vous pour réserver.";
  }
  if (message.includes("Stock insuffisant")) {
    return "Il n'y a plus assez d'exemplaires disponibles pour ces dates.";
  }
  if (message.includes("Dates de location invalides")) {
    return "Les dates choisies ne sont plus valides. Vérifiez-les.";
  }
  if (message.includes("conditions generales")) {
    return "Vous devez accepter les conditions générales.";
  }
  return "La réservation a échoué. Veuillez réessayer.";
}

export async function createBooking(
  request: BookingRequest,
): Promise<CreatedBooking> {
  if (!Number.isInteger(request.quantity) || request.quantity < 1) {
    throw new Error("La quantité doit être d'au moins un exemplaire.");
  }

  const client = await getSupabaseClient();
  if (!client) {
    throw new Error("La connexion au service est indisponible pour le moment.");
  }

  const { data, error } = await client.rpc("create_booking", {
    p_start_at: request.startAt,
    p_end_at: request.endAt,
    // Un identifiant par exemplaire demandé.
    p_product_ids: Array.from(
      { length: request.quantity },
      () => request.productId,
    ),
    p_terms_accepted: request.termsAccepted,
    p_customer_notes: request.customerNotes.trim() || null,
  });

  if (error) throw new Error(toMessage(error.message));

  const row = data as BookingRow;
  return {
    reservationId: row.reservation_id,
    reference: row.reference,
    rentalDays: row.rental_days,
    totalPrice: Number(row.total_price),
  };
}
