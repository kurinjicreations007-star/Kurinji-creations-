import { cache } from "react";
import { piecesTag } from "./pieces";
import { supabaseKey, supabaseUrl } from "./supabase";

/** Who runs the shop and how to reach them, as the owner entered it. Anything left empty is left out of the pages. */
export type Contact = { email: string; phone: string; hours: string; officer: string; officer_title: string; officer_contact: string; return_address: string; return_postage: "" | "shop" | "customer"; refund_days: number | null };
export type Business = { name: string; address: string; state: string; gstin: string };
export type Tracking = { ga4: string; pixel: string };
export const noContact: Contact = { email: "", phone: "", hours: "", officer: "", officer_title: "", officer_contact: "", return_address: "", return_postage: "", refund_days: null };
const all = cache(async () => {
  const res = await fetch(`${supabaseUrl}/rest/v1/store_settings?select=key,value&key=in.(contact,business,tracking)`, { headers: { apikey: supabaseKey }, next: { tags: [piecesTag], revalidate: 300 } });
  if (!res.ok) throw new Error(`The shop's details could not be read (${res.status}).`);
  return Object.fromEntries(((await res.json()) as { key: string; value: object }[]).map((r) => [r.key, r.value]));
});
export const getDetails = async (): Promise<Contact & Business> => { const a = await all(); return { name: "Kurinji Creations", address: "", state: "", gstin: "", ...noContact, ...a.contact, ...a.business }; };
/** Only ids of the right shape are used, because they become part of a script address. */
export const getTracking = async (): Promise<Tracking> => { const t = { ga4: "", pixel: "", ...(await all()).tracking }; return { ga4: /^G-[A-Z0-9]{4,20}$/.test(t.ga4) ? t.ga4 : "", pixel: /^\d{8,20}$/.test(t.pixel) ? t.pixel : "" }; };
