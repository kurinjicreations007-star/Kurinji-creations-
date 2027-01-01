import { NextResponse, type NextRequest } from "next/server";
import { adminRules } from "./lib/csp";

/** Gives each visit to the admin its own code. Next puts it on its scripts; anything slipped into the page does not have it and does not run. */
export function proxy(req: NextRequest) {
  const value = adminRules(btoa(crypto.randomUUID())), headers = new Headers(req.headers);
  headers.set("content-security-policy", value);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", value);
  return res;
}
export const config = { matcher: "/admin/:path*" };
