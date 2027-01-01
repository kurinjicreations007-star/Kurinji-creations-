"use client";
import { createClient } from "@supabase/supabase-js";
import { photoBucket, supabaseKey, supabaseUrl } from "@/lib/supabase";

export const db = createClient(supabaseUrl, supabaseKey, { auth: { storageKey: "kurinji-admin" } });
export type Role = "owner" | "manager" | "support" | "warehouse";
export type Perm = "catalogue" | "stock" | "orders" | "fulfil" | "care" | "refunds" | "reports" | "finance" | "team";
const perms: Record<Exclude<Role, "owner">, Perm[]> = { manager: ["catalogue", "stock", "orders", "fulfil", "care", "refunds", "reports"], support: ["orders", "care"], warehouse: ["orders", "fulfil", "stock"] };
/** What to show each person. The database function has_perm() holds the same list and has the last word. */
export const can = (role: Role, p: Perm) => role === "owner" || perms[role].includes(p);
/** A message of our own, shown to the person as it is. */
export const say = (message: string) => ({ code: "P0001", message });
export type Said = { text: string; bad?: boolean };
const publicPrefix = `${supabaseUrl}/storage/v1/object/public/${photoBucket}/`;

/** Turns a database or network failure into something the shop owner can act on. */
export function explain(e: { message?: string; code?: string } | null | undefined) {
  const m = e?.message ?? "";
  if (e?.code === "42501" || /row-level security|JWT|not authenticated/i.test(m)) return "Your sign-in has ended, or your role does not allow this. Sign out, then sign in again.";
  if (/fetch|network|load failed/i.test(m)) return "No connection to the database. Check your internet and try again.";
  if (e?.code === "23505") return "Two choices are the same. Give each one a different colour or size.";
  // The database writes these messages for people.
  if (e?.code === "P0001") return m;
  return `That did not save. ${m}`;
}
type VariantRow = { id: string; colour: string | null; size: string | null; price_paise: number | null; stock_quantity: number; sort_order: number };
export type Row = {
  id: string; slug: string; name: string; category_id: string | null; short_description: string | null; description: string | null; price_paise: number; compare_at_price_paise: number | null;
  stock_quantity: number; low_stock_threshold: number; colour: string | null; material: string | null; dimensions: string | null; weight_grams: number | null; care_instructions: string | null; video_url: string | null;
  audience: string; occasions: string[]; tags: string[]; size_label: string | null; is_sample: boolean; is_active: boolean; approval_status: string; position: number; gst_bps: number; hsn_code: string | null; return_days: number; specs: Record<string, string>; seo_title: string | null; seo_description: string | null;
  product_images: { image_url: string; alt_text: string | null; sort_order: number }[]; product_variants: VariantRow[];
};
export type Category = { id: string; name: string; parent_id: string | null; attributes: string[] };
const columns = "id,slug,name,category_id,short_description,description,price_paise,compare_at_price_paise,stock_quantity,low_stock_threshold,colour,material,dimensions,weight_grams,care_instructions,video_url,audience,occasions,tags,size_label,is_sample,is_active,approval_status,position,gst_bps,hsn_code,return_days,specs,seo_title,seo_description,product_images(image_url,alt_text,sort_order),product_variants(id,colour,size,price_paise,stock_quantity,sort_order)";

/** Samples are never switched on in the database, so nothing can sell them; showing one is a separate mark. */
export const isShown = (r: Row) => r.approval_status === "approved" && (r.is_active || r.is_sample) && r.product_images.length > 0;
export const showing = (r: Row, on: boolean) => (r.is_sample ? { approval_status: on ? "approved" : "draft" } : { is_active: on, approval_status: "approved" });

export async function listAll() {
  const [products, cats] = await Promise.all([db.from("products").select(columns).order("position").order("created_at", { ascending: false }).order("id"), db.from("product_categories").select("id,name,parent_id,attributes").order("sort_order").order("name")]);
  if (products.error ?? cats.error) throw products.error ?? cats.error;
  const rows = products.data as Row[];
  for (const r of rows) { r.product_images.sort((a, b) => a.sort_order - b.sort_order); r.product_variants.sort((a, b) => a.sort_order - b.sort_order); }
  return { rows, categories: cats.data as Category[] };
}
/** Writes only count if a row came back: without admin access the database silently changes nothing. */
export async function must<T>(write: PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>) {
  const { data, error } = await write;
  if (error) throw error;
  if (!data?.length) throw { code: "42501" };
  return data;
}
export const updateRow = (id: string, change: Partial<Row>) => must(db.from("products").update(change).eq("id", id).select("id"));
export async function call(name: string, args: object) { const { error } = await db.rpc(name, args); if (error) throw error; }
/** Moves stock by the difference and records it in the stock history. */
export async function changeStock(row: Row, to: number) {
  const { error } = await db.rpc("adjust_stock", { p_product: row.id, p_variant: null, p_delta: to - row.stock_quantity, p_reason: "Edited in admin" });
  if (error) throw error;
}
export async function saveProduct(id: string | null, product: Record<string, unknown>) {
  const { data, error } = await db.rpc("save_product", { p_id: id, p: product });
  if (error) throw error;
  return data as string; // the link name
}
export async function deleteRow(row: Row) {
  const { data, error } = await db.from("products").delete().eq("id", row.id).select("id");
  if (error) throw error;
  if (!data.length) throw { code: "42501" };
  await removePhotos(row.product_images.map((i) => i.image_url));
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
