import { rupees } from "@/data/shop";

export type Delivery = { name: string; phone: string; address: string; city: string; state: string; pin: string; note: string };
export const states = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];

/** Ten digits, whatever spaces or country code were typed. */
export const phoneDigits = (v: string) => { const d = v.replace(/\D/g, ""); return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d; };

export function check(d: Delivery): Partial<Record<keyof Delivery, string>> {
  const e: Partial<Record<keyof Delivery, string>> = {};
  if (d.name.trim().length < 2) e.name = "Enter the name for the parcel.";
  if (!/^[6-9]\d{9}$/.test(phoneDigits(d.phone))) e.phone = "Enter a 10-digit Indian mobile number.";
  if (d.address.trim().length < 8) e.address = "Enter the house number, street and area.";
  if (d.city.trim().length < 2) e.city = "Enter the town or city.";
  if (!states.includes(d.state)) e.state = "Choose a state.";
  if (!/^[1-9]\d{5}$/.test(d.pin.trim())) e.pin = "Enter the 6-digit PIN code.";
  return e;
}

type OrderLine = { qty: number; option?: string; piece: { name: string; price: number; options?: { label: string } } };
export function orderMessage(ref: string, lines: OrderLine[], d: Delivery) {
  const total = lines.reduce((n, l) => n + l.qty * l.piece.price, 0);
  return [
    `Hello Kurinji Creations, I would like to order.`, `Reference: ${ref}`, "",
    ...lines.map((l) => `${l.qty} x ${l.piece.name}${l.option ? ` (${l.piece.options?.label}: ${l.option})` : ""}, ${rupees(l.qty * l.piece.price)}`),
    `Total for pieces: ${rupees(total)}`, "",
    "Deliver to:", d.name.trim(), d.address.trim(), `${d.city.trim()}, ${d.state} ${d.pin.trim()}`, `Phone: ${phoneDigits(d.phone)}`,
    ...(d.note.trim() ? ["", `Note: ${d.note.trim()}`] : []),
  ].join("\n");
}
