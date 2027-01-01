"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef } from "react";
import { account, accountStarted, signedInHere } from "@/lib/account";
import { forgetAccount, savedNow, setSaved, useStore } from "@/lib/store";
import { usePieces } from "./pieces-provider";

/** Keeps the saved pieces of a signed-in customer the same on every device. */
export function AccountSync() {
  const { saved } = useStore(), pieces = usePieces(), all = useRef(pieces), link = useRef<{ db: SupabaseClient; user: string; remote: Set<string> }>(undefined), queue = useRef(Promise.resolve());
  useEffect(() => { all.current = pieces; }, [pieces]);
  const push = useRef(() => {
    queue.current = queue.current.then(async () => {
      const l = link.current; if (!l) return;
      const want = new Set(savedNow().saved.flatMap((s) => all.current.find((p) => p.slug === s)?.id ?? [])), known = new Set(all.current.map((p) => p.id));
      // A piece that is hidden for now stays on the list.
      const add = [...want].filter((id) => !l.remote.has(id)), drop = [...l.remote].filter((id) => known.has(id) && !want.has(id));
      if (add.length && !(await l.db.from("wishlist_items").upsert(add.map((product_id) => ({ user_id: l.user, product_id })), { onConflict: "user_id,product_id", ignoreDuplicates: true })).error) add.forEach((id) => l.remote.add(id));
      if (drop.length && !(await l.db.from("wishlist_items").delete().in("product_id", drop)).error) drop.forEach((id) => l.remote.delete(id));
    }).catch(() => undefined);
  });
  useEffect(() => {
    let stop = () => {}, over = false, started = false;
    const start = async () => {
      if (started) return; started = true;
      const db = await account(); if (over) return;
      const enter = async (user: string) => {
        if (link.current?.user === user) return;
        const { data, error } = await db.from("wishlist_items").select("product_id").order("created_at", { ascending: false });
        if (error || over) return;
        const remote = data.map((r) => r.product_id as string), slugs = remote.flatMap((id) => all.current.find((p) => p.id === id)?.slug ?? []), here = savedNow();
        // The first time on this device both lists are joined. After that the account's list is the right one.
        setSaved(user, here.owner === user ? slugs : [...new Set([...here.saved, ...slugs])]);
        link.current = { db, user, remote: new Set(remote) }; push.current();
      };
      const { data } = db.auth.onAuthStateChange((event, session) => {
        if (session) { const id = session.user.id; setTimeout(() => void enter(id), 0); }
        else if (event === "SIGNED_OUT") { link.current = undefined; forgetAccount(); }
      });
      stop = () => data.subscription.unsubscribe();
    };
    if (signedInHere()) void start(); else window.addEventListener(accountStarted, start, { once: true });
    return () => { over = true; stop(); window.removeEventListener(accountStarted, start); };
  }, []);
  useEffect(() => { push.current(); }, [saved]);
  return null;
}
