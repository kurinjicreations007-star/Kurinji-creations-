import { rupees } from "@/data/shop";

export type Delivery = { name: string; phone: string; email: string; address: string; city: string; state: string; pin: string; note: string };
export const states = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];

/** Ten digits, whatever spaces or country code were typed. */
export const phoneDigits = (v: string) => { const d = v.replace(/\D/g, ""); return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d; };

export function check(d: Delivery): Partial<Record<keyof Delivery, string>> {
  const e: Partial<Record<keyof Delivery, string>> = {};
  if (d.name.trim().length < 2) e.name = "Enter the name for the parcel.";
  if (!/^[6-9]\d{9}$/.test(phoneDigits(d.phone))) e.phone = "Enter a 10-digit Indian mobile number.";
  if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = "Check the email address, or leave it empty.";
  if (d.address.trim().length < 8) e.address = "Enter the house number, street and area.";
  if (d.city.trim().length < 2) e.city = "Enter the town or city.";
  if (!states.includes(d.state)) e.state = "Choose a state.";
  if (!/^[1-9]\d{5}$/.test(d.pin.trim())) e.pin = "Enter the 6-digit PIN code.";
  return e;
}

/** The delivery charge in one sentence. Areas can have their own. */
export const deliveryWords = (s: { delivery: number; freeAbove: number | null; zones: boolean }) => {
  const free = s.freeAbove !== null ? `, and free from ${rupees(s.freeAbove)}` : "";
  return s.zones ? `The delivery charge depends on your PIN code${free}.` : s.delivery ? `Delivery is ${rupees(s.delivery)}${free}.` : "Delivery is free.";
};

/** What a customer reads about one piece when it is not where the rest of the order is. */
export const itemWords: Record<string, string> = { packed: "Packed", shipped: "On its way", delivered: "Delivered", cancelled: "Cancelled", return_requested: "Return asked for", return_approved: "Return accepted", returned: "Returned", refund_processing: "Returned, refund on its way", refunded: "Refunded", replaced: "Exchanged" };

type OrderLine = { qty: number; price: number; choice: string; piece: { name: string } };
export function orderMessage(ref: string, lines: OrderLine[], d: Delivery) {
  const total = lines.reduce((n, l) => n + l.qty * l.price, 0);
  return [
    `Hello Kurinji Creations, I would like to order.`, `Reference: ${ref}`, "",
    ...lines.map((l) => `${l.qty} x ${l.piece.name}${l.choice && ` (${l.choice})`}, ${rupees(l.qty * l.price)}`),
    `Total for pieces: ${rupees(total)}`, "",
    "Deliver to:", d.name.trim(), d.address.trim(), `${d.city.trim()}, ${d.state} ${d.pin.trim()}`, `Phone: ${phoneDigits(d.phone)}`,
    ...(d.note.trim() ? ["", `Note: ${d.note.trim()}`] : []),
  ].join("\n");
}

/** What a bag costs, worked out by the database. All amounts are in paise. */
export type Quote = {
  problems: { product_id?: string; variant_id?: string | null; code: string; message: string }[]; count: number;
  subtotal_paise: number; discount_paise: number; coupon: string | null; coupon_error: string | null; shipping_paise: number; cod_fee_paise: number; total_paise: number;
  cod_available: boolean; express_available: boolean; express_paise: number | null; standard_paise: number; free_above_paise: number | null; cod_fee_setting_paise: number | null;
  delivery: PinAnswer;
};
export type PinAnswer = { valid: boolean; charge_paise?: number | null; serviceable?: boolean; known?: boolean; cod?: boolean; min_date?: string; max_date?: string };
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
export const arrives = (from?: string | null, to?: string | null) => from && to ? (from === to ? `Arrives by ${day(to)}` : `Arrives between ${day(from)} and ${day(to)}`) : "";
