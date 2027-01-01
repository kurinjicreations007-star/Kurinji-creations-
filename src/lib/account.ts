"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rowOf, type AddressRow } from "./address";
import { supabaseKey, supabaseUrl } from "./supabase";

/** A customer's sign-in, kept apart from the admin's. The library is loaded only by people who have an account or open the account page. */
const KEY = "kurinji-account";
export const accountStarted = "kurinji-account-started";
let client: Promise<SupabaseClient> | undefined;
export const signedInHere = () => { try { return localStorage.getItem(KEY) !== null; } catch { return false; } };
export const account = () => (client ??= import("@supabase/supabase-js").then(({ createClient }) => {
  // Only the account page reads sign-in links, so an admin's link is never taken by mistake.
  const c = createClient(supabaseUrl, supabaseKey, { auth: { storageKey: KEY, detectSessionInUrl: location.pathname.startsWith("/account") } });
  queueMicrotask(() => window.dispatchEvent(new Event(accountStarted)));
  return c;
}));
/** Sent with an order so that it lands in the customer's history. Empty when nobody is signed in. */
export async function accountHeader(): Promise<Record<string, string>> {
  if (!signedInHere()) return {};
  const { data } = await (await account()).auth.getSession().catch(() => ({ data: { session: null } }));
  return data.session ? { authorization: `Bearer ${data.session.access_token}` } : {};
}
export type Profile = { name: string; phone: string };
export type Customer = { email: string; profile: Profile; addresses: AddressRow[] };
/** What checkout can fill in, or nothing when nobody is signed in. */
export async function customer(): Promise<Customer | null> {
  const c = await account(), { data } = await c.auth.getSession();
  if (!data.session) return null;
  const [p, a] = await Promise.all([c.from("customer_profiles").select("name,phone").maybeSingle(), c.from("addresses").select("id,name,phone,address,city,state,pincode").order("created_at", { ascending: false })]);
  if (p.error ?? a.error) throw p.error ?? a.error;
  return { email: data.session.user.email ?? "", profile: p.data ?? { name: String(data.session.user.user_metadata.full_name ?? "").slice(0, 100), phone: "" }, addresses: a.data as AddressRow[] };
}
export async function saveAddress(d: Parameters<typeof rowOf>[0]) { const { error } = await (await account()).from("addresses").insert(rowOf(d)); if (error) throw error; }

export function explain(e: unknown) {
  const { code = "", message = "" } = (e ?? {}) as { code?: string; message?: string };
  if (code === "invalid_credentials") return "That email or password is not right.";
  if (code === "email_not_confirmed") return "Open the link we emailed you first, then sign in.";
  if (code === "user_already_exists") return "That email already has an account. Sign in instead.";
  if (code === "otp_expired") return "That code is wrong or too old. Ask for a new one.";
  if (code === "same_password") return "Choose a password you have not used here before.";
  if (code === "weak_password") return "Choose a harder password.";
  if (/rate_limit|rate limit/i.test(code + message)) return "Too many tries. Wait a few minutes, then try again.";
  if (/fetch|network|load failed/i.test(message)) return "No connection. Check your internet and try again.";
  if (code === "42501" || /JWT|session/i.test(message)) return "Your sign-in has ended. Please sign in again.";
  return code === "P0001" ? message : "Something went wrong. Please try again.";
}
