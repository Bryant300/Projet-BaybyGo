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
