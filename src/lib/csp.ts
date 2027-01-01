import { supabaseUrl } from "./supabase";

const rules = (script: string) => Object.entries({
  "default-src": "'self'",
  "script-src": script,
  // React and Razorpay set styles on elements.
  "style-src": "'self' 'unsafe-inline'",
  "img-src": `'self' data: blob: ${supabaseUrl} https://images.unsplash.com https://*.razorpay.com https://*.google-analytics.com https://www.googletagmanager.com https://www.facebook.com`,
  "font-src": "'self' data:",
  "connect-src": `'self' ${supabaseUrl} https://*.razorpay.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net`,
  "frame-src": "https://*.razorpay.com https://www.youtube-nocookie.com",
  "form-action": "'self' https://api.razorpay.com",
  "object-src": "'none'", "base-uri": "'self'", "frame-ancestors": "'none'",
  // A blocked address shows up under Shop health.
  "report-uri": "/api/trouble",
}).map(([k, v]) => `${k} ${v}`).join("; ");
const dev = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

/** Where the shop's pages may load things from. They are made ahead of time, so their own small scripts cannot each carry a one-time code; that is why 'unsafe-inline' is here. */
export const shopRules = rules(`'self' 'unsafe-inline'${dev} https://checkout.razorpay.com https://www.googletagmanager.com https://connect.facebook.net`);
/** The admin is made for each visit, so there only scripts with that visit's code run. */
export const adminRules = (code: string) => rules(`'self' 'nonce-${code}' 'strict-dynamic'${dev}`);
