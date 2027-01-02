import "server-only";
import { canEmail, canWhatsapp } from "./messages";
import { piecesTag } from "./pieces";
import { canPayOnline } from "./razorpay";
import { canTakeOrders } from "./server";
import { supabaseKey, supabaseUrl } from "./supabase";
import { upiOk } from "./upi";

/** How the shop sells right now. Without the server keys, or with no way to pay switched on, orders go through WhatsApp. */
export type Selling = { orders: boolean; online: boolean; cod: boolean; /** To the shop's own UPI ID, checked by staff. */ upi: boolean; delivery: number; freeAbove: number | null; pins: boolean; /** Some areas have their own delivery charge. */ zones: boolean; /** Which ways of writing to customers are connected. */ email: boolean; whatsapp: boolean };
type Settings = { key: string; value: Record<string, number | string | boolean | null> }[];
const read = async <T,>(path: string): Promise<T> => {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: { apikey: supabaseKey }, next: { tags: [piecesTag], revalidate: 300 } });
  if (!res.ok) throw new Error(`The settings could not be read (${res.status}).`);
  return res.json();
};
export async function getSelling(): Promise<Selling> {
  const [rows, pins, zones] = await Promise.all([read<Settings>("store_settings?select=key,value&key=in.(shipping,cod,upi)"), read<unknown[]>("serviceable_pincodes?select=prefix&limit=1"), read<unknown[]>("serviceable_pincodes?select=prefix&charge_paise=not.is.null&is_active=is.true&limit=1")]);
  const of = (k: string) => rows.find((r) => r.key === k)?.value ?? {}, ship = of("shipping"), online = canTakeOrders() && canPayOnline(), cod = canTakeOrders() && of("cod").enabled === true, upi = canTakeOrders() && of("upi").enabled === true && upiOk(String(of("upi").id ?? ""));
  return { orders: online || cod || upi, online, cod, upi, delivery: Number(ship.standard_paise ?? 0) / 100, freeAbove: ship.free_above_paise == null ? null : Number(ship.free_above_paise) / 100, pins: pins.length > 0, zones: zones.length > 0, email: canEmail(), whatsapp: canWhatsapp() };
}
