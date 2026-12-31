import type { Picture, Piece } from "@/data/shop";

/** A row of public.shop_pieces. */
export type Row = {
  slug: string; name: string; category: string; price: number; summary: string; details: string[]; images: Picture[];
  option_label: string | null; option_values: string[]; sold_out: boolean; hidden: boolean; sample: boolean; position: number;
};
export const columns = "slug,name,category,price,summary,details,images,option_label,option_values,sold_out,hidden,sample,position";
export const toPiece = (r: Row): Piece => ({
  slug: r.slug, name: r.name, category: r.category, price: r.price, summary: r.summary, details: r.details, images: r.images,
  options: r.option_label ? { label: r.option_label, values: r.option_values } : undefined, soldOut: r.sold_out, sample: r.sample,
});
