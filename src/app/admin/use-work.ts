"use client";
import { useCallback, useEffect, useState } from "react";
import { explain, refreshShop, type Said } from "./db";

/** Loads a screen, runs its changes one at a time, and keeps the line that says what happened. */
export function useWork<T>(load: () => Promise<T>, shop = false) {
  const [data, setData] = useState<T>(), [msg, setMsg] = useState<Said>(), [busy, setBusy] = useState(false);
  const read = useCallback(async () => setData(await load()), [load]);
  useEffect(() => { read().catch((e) => setMsg({ text: explain(e), bad: true })); }, [read]);
  const run = async (job: () => Promise<string>) => {
    setBusy(true);
    try { const text = await job(); await read(); setMsg({ text: !shop || (await refreshShop()) ? text : `${text} The shop will show it within five minutes.` }); return true; } catch (e) { setMsg({ text: explain(e as Error), bad: true }); return false; } finally { setBusy(false); }
  };
  return { data, msg, busy, run };
}
