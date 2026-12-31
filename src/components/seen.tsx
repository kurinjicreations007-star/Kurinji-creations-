"use client";
import { useEffect } from "react";
import { markSeen, useStore } from "@/lib/store";
import { supabaseKey, supabaseUrl } from "@/lib/supabase";
import { PieceCard } from "./piece-card";

/** Remembers this piece in the browser, counts the look for “Most popular”, and shows the ones before it. */
export function Seen({ id, slug }: { id: string; slug: string }) {
  const list = useStore().seen.filter((p) => p.slug !== slug).slice(0, 4);
  useEffect(() => {
    markSeen(slug);
    const key = `looked-${id}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { return; }
    void fetch(`${supabaseUrl}/rest/v1/rpc/track_view`, { method: "POST", headers: { apikey: supabaseKey, "content-type": "application/json" }, body: JSON.stringify({ p_id: id }) }).catch(() => undefined);
  }, [id, slug]);
  return list.length > 0 && <section className="section" aria-labelledby="seen-h"><h2 id="seen-h">You looked at</h2><div className="grid">{list.map((p) => <PieceCard key={p.slug} piece={p} />)}</div></section>;
}
