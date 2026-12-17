import { getSupabaseClient } from "../../../lib/supabase";
import { fetchCatalogue, fetchProductAvailability } from "../../catalogue/services/catalogueService";
import type { ChangeArticlePayload } from "../components/ChangeArticleModal";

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
type QuoteRequest = {
  startAt: string;
  endAt: string;
  productId: string;
  quantity: number;
  code: string;
};

export type BookingRequest = QuoteRequest & {
  expectedTotal: number;
  termsAccepted: boolean;
  customerNotes: string;
};

export type BookingQuote = {
  unitPrice: number;
  rentalDays: number;
  subtotal: number;
  discount: number;
  total: number;
};

export type CreatedBooking = {
  reservationId: string;
  reference: string;
  rentalDays: number;
  totalPrice: number;
};

// Réponse de la fonction SQL book_product (noms en snake_case).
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
  if (/Stock insuffisant|prevent_overlapping|conflit de reservation|exemplaires sont indisponibles/.test(message)) {
    return "Il n'y a plus assez d'exemplaires disponibles pour ces dates.";
  }
  if (message.includes("Dates de location invalides")) {
    return "Les dates choisies ne sont plus valides. Vérifiez-les.";
  }
  if (message.includes("conditions generales")) {
    return "Vous devez accepter les conditions générales.";
  }
  if (message.includes("Code promotionnel")) return "Code promotionnel invalide ou expiré.";
  if (message.includes("Tarif modifié")) return "Le tarif a changé. Actualisez le montant avant de confirmer.";
  if (message.includes("Tarif indisponible")) return "Le tarif de cet article est indisponible.";
  if (message.includes("48 h")) return "Le changement doit précéder le retrait de 48 heures au minimum.";
  if (message.includes("30 jours")) return "La prolongation est limitée à 30 jours.";
  if (message.includes("deja en attente")) return "Une demande de prolongation est déjà en attente.";
  if (/remise ou taxe|Paiement ou caution|Prolongation en cours/.test(message)) {
    return "Pour cette réservation, contactez l’agence avant de poursuivre.";
  }
  if (/après le retrait|depassee|annulee|Aucun article|introuvable|date de retour invalide/.test(message)) {
    return "Cette opération n’est plus possible. Vérifiez le statut et les dates de la réservation.";
  }
  return "Impossible de traiter votre demande. Vérifiez vos réservations avant de réessayer.";
}

async function requireClient() {
  const client = await getSupabaseClient();
  if (!client) {
    throw new Error("La connexion au service est indisponible pour le moment.");
  }

  return client;
}

function quoteParams(request: QuoteRequest) {
  if (!Number.isInteger(request.quantity) || request.quantity < 1) {
    throw new Error("La quantité doit être d'au moins un exemplaire.");
  }
  return {
    p_start_at: request.startAt,
    p_end_at: request.endAt,
    p_product_id: request.productId,
    p_quantity: request.quantity,
    p_code: request.code.trim() || null,
  };
}

export async function quoteBooking(request: QuoteRequest, signal: AbortSignal): Promise<BookingQuote> {
  const client = await requireClient();
  const { data, error } = await client.rpc("quote_product_booking", quoteParams(request)).abortSignal(signal);
  if (error || !data) throw new Error(toMessage(error?.message ?? ""));
  return {
    unitPrice: Number(data.unit_price_per_day),
    rentalDays: data.rental_days,
    subtotal: Number(data.subtotal),
    discount: Number(data.discount_amount),
    total: Number(data.total_price),
  };
}

export async function createBooking(request: BookingRequest): Promise<CreatedBooking> {
  const client = await requireClient();
  const { data, error } = await client.rpc("book_product", {
    ...quoteParams(request),
    p_expected_total: request.expectedTotal,
    p_terms_accepted: request.termsAccepted,
    p_customer_notes: request.customerNotes.trim() || null,
  });

  if (error) throw new Error(toMessage(error.message));

  const row = data as BookingRow;
  notifyBooking(row.reservation_id, "confirmed");
  return {
    reservationId: row.reservation_id,
    reference: row.reference,
    rentalDays: row.rental_days,
    totalPrice: Number(row.total_price),
  };
}

// COM01 : la fonction serveur relit la réservation avec la session de la famille puis passe par le mailer.
// L'envoi ne doit jamais bloquer ni faire échouer l'action déjà validée en base.
function notifyBooking(reservationId: string, kind: "confirmed" | "cancelled") {
  void getSupabaseClient()
    .then(client => client?.functions.invoke("reservation-emails", { body: { reservationId, kind } }))
    .catch(() => undefined);
}

async function changeBooking(operation: string, id: string, params: Record<string, unknown>) {
  const client = await requireClient();
  const { error } = await client.rpc(operation, { p_reservation_id: id, ...params });
  if (error) throw new Error(toMessage(error.message));
}

export async function cancelBooking(id: string, reason?: string) {
  await changeBooking("cancel_my_reservation", id, { p_reason: reason?.trim() || null });
  notifyBooking(id, "cancelled");
}

export async function editBooking(id: string, startAt: string, endAt: string) {
  await changeBooking("update_my_reservation_dates", id, { p_start_at: startAt, p_end_at: endAt });
  notifyBooking(id, "confirmed");
}

export function requestExtension(id: string, newReturn: string) {
  return changeBooking("request_extension", id, { p_new_return_at: newReturn });
}

export function changeArticle(id: string, request: ChangeArticlePayload) {
  return changeBooking("change_my_reservation_article", id, {
    p_old_slug: request.oldProductSlug,
    p_new_product_id: request.newProductId,
    p_expected_rate: request.newUnitPricePerDay,
    p_reason: request.reason ?? null,
  });
}

export async function loadReplacements(pickupAt: Date, returnAt: Date, signal: AbortSignal) {
  const [categories, stock] = await Promise.all([
    fetchCatalogue(signal),
    fetchProductAvailability(pickupAt.toISOString(), returnAt.toISOString(), signal),
  ]);
  return categories.flatMap(category => category.products.flatMap(product => {
    if ((stock.get(product.id) ?? 0) < 1 || product.pricePerDay === null) return [];
    return [{
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      unitPricePerDay: product.pricePerDay,
    }];
  }));
}
