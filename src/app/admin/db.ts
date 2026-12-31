"use client";
import { createClient } from "@supabase/supabase-js";
import { columns, type Row } from "@/lib/rows";
import { photoBucket, supabaseKey, supabaseUrl } from "@/lib/supabase";

export const db = createClient(supabaseUrl, supabaseKey, { auth: { storageKey: "kurinji-admin" } });
const publicPrefix = `${supabaseUrl}/storage/v1/object/public/${photoBucket}/`;

/** Turns a database or network failure into something the shop owner can act on. */
export function explain(e: { message?: string; code?: string } | null | undefined) {
  const m = e?.message ?? "";
  if (e?.code === "42501" || /row-level security|JWT|not authenticated/i.test(m)) return "Your sign-in has ended or has no admin access. Sign out, then sign in again.";
  if (/fetch|network|load failed/i.test(m)) return "No connection to the database. Check your internet and try again.";
  return `That did not save. ${m}`;
}
export async function listRows() {
  const { data, error } = await db.from("shop_pieces").select(columns).order("position").order("slug");
  if (error) throw error;
  return data as Row[];
}
/** Writes only count if a row came back: without admin access the database silently changes nothing. */
export async function updateRow(slug: string, change: Partial<Row>) {
  const { data, error } = await db.from("shop_pieces").update({ ...change, updated_at: new Date().toISOString() }).eq("slug", slug).select(columns);
  if (error) throw error;
  if (!data.length) throw { code: "42501" };
  return data[0] as Row;
}
export async function insertRow(row: Row) {
  for (let n = 1; ; n++) {
    const slug = n === 1 ? row.slug : `${row.slug}-${n}`;
    const { data, error } = await db.from("shop_pieces").insert({ ...row, slug }).select(columns).single();
    if (!error) return data as Row;
    if (error.code !== "23505" || n > 20) throw error;
  }
}
export async function deleteRow(row: Row) {
  const { data, error } = await db.from("shop_pieces").delete().eq("slug", row.slug).select("slug");
  if (error) throw error;
  if (!data.length) throw { code: "42501" };
  await removePhotos(row.images.map((i) => i.src));
}
/** Shrinks the photo first, which also drops the place it was taken. */
export async function uploadPhoto(file: File) {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error(`${file.name} cannot be read. Save it as JPG and try again.`); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob) throw new Error(`${file.name} could not be prepared.`);
  const name = `${crypto.randomUUID()}.jpg`, { error } = await db.storage.from(photoBucket).upload(name, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw error;
  return publicPrefix + name;
}
/** Leaves the site's built-in sample pictures alone. A photo left behind does no harm, so failures are ignored. */
export async function removePhotos(srcs: string[]) {
  const names = srcs.filter((s) => s.startsWith(publicPrefix)).map((s) => s.slice(publicPrefix.length));
  if (names.length) await db.storage.from(photoBucket).remove(names).catch(() => undefined);
}
/** True when the shop has been told to show the change now; otherwise it follows within five minutes. */
export async function refreshShop() {
  const { data } = await db.auth.getSession();
  return fetch("/api/refresh", { method: "POST", headers: { authorization: `Bearer ${data.session?.access_token}` } }).then((r) => r.ok, () => false);
}
