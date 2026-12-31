import type { MetadataRoute } from "next";
import { pieces, shop } from "@/data/shop";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/shop", "/made-to-order", "/help", ...pieces.map((p) => `/piece/${p.slug}`)].map((p) => ({ url: shop.url + p }));
}
