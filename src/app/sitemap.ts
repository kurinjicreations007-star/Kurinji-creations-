import type { MetadataRoute } from "next";
import { shop, typesOf } from "@/data/shop";
import { getPieces } from "@/lib/pieces";
/** Samples are left out: they are examples, not things for sale. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pieces = (await getPieces()).filter((p) => !p.sample);
  return [
    ...["", "/shop", "/made-to-order", "/help", "/shipping", "/returns", "/contact", "/privacy", "/terms"].map((p) => ({ url: shop.url + p })),
    ...typesOf(pieces).map((t) => ({ url: `${shop.url}/shop?type=${encodeURIComponent(t.slug)}` })),
    ...pieces.map((p) => ({ url: `${shop.url}/piece/${p.slug}`, images: p.images.map((i) => (i.src.startsWith("/") ? shop.url + i.src : i.src).replace(/&/g, "&amp;")) })),
  ];
}
