import { supabaseKey, supabaseUrl } from "./supabase";

const KEY = "kurinji-visits";
/** Adds one to today's total, once a day from each browser. Nothing about the visitor is sent or kept. */
export function countVisit(kind: "visit" | "bag" | "checkout" | "whatsapp") {
  try {
    const day = new Date().toDateString(), old = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { day?: string; kinds?: string[] }, kinds = old.day === day ? old.kinds ?? [] : [];
    if (kinds.includes(kind)) return;
    localStorage.setItem(KEY, JSON.stringify({ day, kinds: [...kinds, kind] }));
  } catch { return; }
  void fetch(`${supabaseUrl}/rest/v1/rpc/count_visit`, { method: "POST", keepalive: true, headers: { apikey: supabaseKey, "content-type": "application/json" }, body: JSON.stringify({ p_kind: kind }) }).catch(() => undefined);
}
