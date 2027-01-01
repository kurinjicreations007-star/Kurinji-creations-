import { cache } from "react";
import { piecesTag } from "./pieces";
import { supabaseKey, supabaseUrl } from "./supabase";

/** The message at the top of every page, if there is one. */
export const getAnnouncement = cache(async () => {
  const res = await fetch(`${supabaseUrl}/rest/v1/store_settings?select=value&key=eq.home`, { headers: { apikey: supabaseKey }, next: { tags: [piecesTag], revalidate: 300 } });
  if (!res.ok) throw new Error(`The message could not be read (${res.status}).`);
  return ((await res.json()) as { value: { announcement?: string } }[])[0]?.value.announcement ?? "";
});
