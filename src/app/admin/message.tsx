"use client";
import type { FormEvent } from "react";
import { db, must } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

const load = async () => { const { data, error } = await db.from("store_settings").select("value").eq("key", "home").limit(1); if (error) throw error; return (data[0]?.value ?? {}) as Record<string, string>; };

/** One line at the top of every page. */
export function Message() {
  const { data, msg, busy, run } = useWork(load, true);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const announcement = String(new FormData(e.currentTarget).get("announcement") ?? "").trim();
    void run(async () => { await must(db.from("store_settings").update({ value: { ...data, announcement }, updated_at: new Date().toISOString() }).eq("key", "home").select("key")); return announcement ? "The message is on every page." : "No message is shown."; });
  };
  return (
    <>
      <h1>Shop message</h1>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Loading the message…</p> :
        <form className="adm-form stack" onSubmit={save} noValidate>
          <div className="field"><label htmlFor="announcement">Message at the top of every page (optional)</label><input id="announcement" name="announcement" maxLength={120} defaultValue={data.announcement} aria-describedby="ann-n" /><p className="muted" id="ann-n">For example, when you are away or have an offer. Leave it empty for none.</p></div>
          <div><button className="btn" disabled={busy}>Save</button></div>
        </form>}
    </>
  );
}
