import type { MetadataRoute } from "next";
import { shop } from "@/data/shop";
import { getPieces } from "@/lib/pieces";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return ["", "/shop", "/made-to-order", "/help", ...(await getPieces()).map((p) => `/piece/${p.slug}`)].map((p) => ({ url: shop.url + p }));
}
