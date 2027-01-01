import type { NextConfig } from "next";
import { shopRules } from "./src/lib/csp";
import { supabaseUrl } from "./src/lib/supabase";

const db = new URL(supabaseUrl);

const config: NextConfig = {
  poweredByHeader: false,
  images: {
    qualities: [75, 88],
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" /* the four products from the earlier website */ }, { protocol: db.protocol.slice(0, -1) as "http" | "https", hostname: db.hostname, port: db.port, pathname: "/storage/v1/object/public/**" }],
    dangerouslyAllowLocalIP: db.hostname === "127.0.0.1", // tests only
  },
  // The shop opens on its pieces. Temporary, so that browsers do not remember it if a home page comes back.
  redirects: async () => [{ source: "/", destination: "/shop", permanent: false }],
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      // The Razorpay window must still be able to answer the page that opened it.
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    ],
  }, { source: "/((?!admin(?:/|$)).*)", headers: [{ key: "Content-Security-Policy", value: shopRules }] }], // the admin gets its own, in src/proxy.ts
};
export default config;
