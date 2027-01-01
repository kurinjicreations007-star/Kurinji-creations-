"use client";
import { useEffect } from "react";
import { whatsappLink } from "@/data/shop";
import { tellTrouble } from "@/lib/tell-trouble";
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // One that has a digest happened on the server, which has written it down already.
  useEffect(() => { if (!error.digest) tellTrouble(error); }, [error]);
  return <div className="wrap page"><h1>This page did not load</h1><p className="lead">Something went wrong on our side. Your bag is safe. Try again, or <a href={whatsappLink("Hello, a page on your shop did not load.")}>write to us on WhatsApp</a>.</p><button type="button" className="btn" onClick={reset}>Try again</button></div>;
}
