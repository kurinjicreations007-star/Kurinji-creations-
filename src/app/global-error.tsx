"use client";
import { useEffect } from "react";
import { shop } from "@/data/shop";
import { tellTrouble } from "@/lib/tell-trouble";
/** Shown when even the frame of the page failed, so it uses nothing else of the shop. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { if (!error.digest) tellTrouble(error); }, [error]);
  return <html lang="en-IN"><body style={{ margin: 0, padding: "4rem 1.5rem", background: "#010511", color: "#f3f6fd", font: "18px/1.6 sans-serif" }}><title>Kurinji Creations</title><h1>The shop did not load</h1><p>Something went wrong on our side. Please try again in a minute, or write to us on <a style={{ color: "#a9bdf5" }} href={`https://wa.me/${shop.whatsapp}`}>WhatsApp</a>.</p><p><a style={{ color: "#a9bdf5" }} href="/">Open the shop again</a></p></body></html>;
}
