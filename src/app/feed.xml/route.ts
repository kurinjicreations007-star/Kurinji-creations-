import { feed } from "@/lib/feed";
import { getPieces } from "@/lib/pieces";
import { getSelling } from "@/lib/selling";

export const dynamic = "force-dynamic"; // the product list itself is kept for five minutes
export async function GET() {
  const [pieces, selling] = await Promise.all([getPieces(), getSelling()]);
  return new Response(feed(pieces, selling), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300", "x-robots-tag": "noindex" } });
}
