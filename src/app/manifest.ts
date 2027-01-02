import type { MetadataRoute } from "next";
import { shop } from "@/data/shop";

/** Lets a customer keep the shop on the home screen of a phone, where it opens like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: shop.name, short_name: "Kurinji", start_url: "/shop", display: "standalone", background_color: "#010511", theme_color: "#010511", icons: [192, 512].flatMap((n) => (["any", "maskable"] as const).map((purpose) => ({ src: `/brand/app-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose }))) };
}
