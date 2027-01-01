import { cache } from "react";
import { piecesTag } from "./pieces";
import { supabaseKey, supabaseUrl } from "./supabase";

export type HomeText = { headline: string; text: string; announcement: string };
export type Banner = { id: string; title: string; body: string | null; image_url: string; link: string; button: string };
const read = async <T,>(path: string): Promise<T> => {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: { apikey: supabaseKey }, next: { tags: [piecesTag], revalidate: 300 } });
  if (!res.ok) throw new Error(`The home page could not be read (${res.status}).`);
  return res.json();
};
export const getHomeText = cache(async () => (await read<{ value: HomeText }[]>("store_settings?select=value&key=eq.home"))[0]?.value ?? { headline: "", text: "", announcement: "" });
/** Only banners that are switched on and within their dates; the database leaves out the others. */
export const getBanners = () => read<Banner[]>("banners?select=id,title,body,image_url,link,button&is_active=is.true&order=sort_order,created_at&limit=6");
