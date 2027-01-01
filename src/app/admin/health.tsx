"use client";
import { useCallback, useState } from "react";
import { call, db } from "./db";
import type { Keys } from "./settings";
import { Status } from "./status";
import { useWork } from "./use-work";

type Problem = { id: string; side: "server" | "browser"; place: string; message: string; times: number; last_at: string };
type Report = { problems: Problem[]; failed_messages: number; daily_at: string | null; backup_at: string | null; orders: number; site: { ok?: boolean; secret?: "missing" | "wrong" | "works" } };
const DAY = 86_400_000;
const when = (t: string) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const old = (t: string | null, days: number) => !t || Date.now() - new Date(t).getTime() > days * DAY;

/** Is the shop all right? What went wrong, what needs doing, and the backup. */
export function Health({ keys }: { keys: Keys }) {
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    const [{ data, error }, { data: s }] = await Promise.all([db.rpc("shop_health"), db.auth.getSession()]); if (error) throw error;
    const site = await fetch("/api/health", { cache: "no-store", headers: { authorization: `Bearer ${s.session?.access_token}` } }).then((r) => r.json(), () => ({}));
    return { ...data, site } as Report;
  }, []);
  const { data: r, msg, busy, run } = useWork(load);
  const backup = async () => {
    setSaving(true);
    await run(async () => {
      const { data, error } = await db.rpc("shop_backup"); if (error) throw error;
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })); a.download = `kurinji-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      return "Downloaded. Keep the file somewhere private, not only on this device.";
    });
    setSaving(false);
  };
  const checks: [string, boolean, string][] = r ? [
    ["Shop", r.site.ok === true, r.site.ok ? "Visitors can see it." : "The shop could not read its database just now. Visitors see the last good copy. Look at status.supabase.com."],
    ["Secret key", r.site.secret === "works", r.site.secret === "works" ? "Orders on the site can be taken." : r.site.secret === "missing" ? "Orders go by WhatsApp. To take them on the site, add SUPABASE_SERVICE_ROLE_KEY in Vercel." : "The secret key in Vercel does not belong to this database, so orders on the site would fail. Replace SUPABASE_SERVICE_ROLE_KEY, and remove SUPABASE_SECRET_KEY if it is there."],
    ["Daily clean-up", keys.daily && !old(r.daily_at, 2), keys.daily ? (r.daily_at ? `Last ran ${when(r.daily_at)}.` : "Has not run yet. It runs each morning.") : "Add CRON_SECRET in Vercel."],
    ["Messages to customers", !r.failed_messages, r.failed_messages ? `${r.failed_messages} could not be sent in the last 7 days. Each order shows which.` : "None failed in the last 7 days."],
    ["Backup", !old(r.backup_at, 31), r.backup_at ? `Last downloaded ${when(r.backup_at)}.` : "None downloaded yet."],
  ] : [];
  return (
    <>
      <h1>Shop health</h1>
      <Status msg={msg} />
      {!r ? !msg && <p className="muted">Checking…</p> : <>
        <ul className="adm-rows checks">{checks.map(([name, ok, text]) => <li key={name}><span><strong>{name}</strong> {text}</span><span className={ok ? undefined : "error"}>{ok ? "Good" : "Look at this"}</span></li>)}</ul>
        <section aria-labelledby="bk-h"><h2 id="bk-h" className="step">Backup</h2><p className="lead">One file with your products, orders, customers and settings. Download it once a month, and before any big change. It holds customers’ names and addresses, so keep it private. Photos and passwords are not in it, so keep your own copies of your photos.</p>
          <button type="button" className="btn" disabled={busy} onClick={() => void backup()}>{saving ? "Preparing…" : "Download a backup"}</button></section>
        <section aria-labelledby="pr-h"><h2 id="pr-h" className="step">Problems</h2>{r.problems.length ? <><p className="lead">Send these to whoever looks after the site. Ones marked “visitor’s browser” can come from an old phone, so look only if they repeat.</p>
          <ul className="adm-rows">{r.problems.map((p) => <li key={p.id}><span className="problem"><strong>{p.side === "server" ? "Server" : "Visitor’s browser"}, {p.place}</strong><span>{p.message}</span><span className="muted">{p.times === 1 ? "Once" : `${p.times} times`}, last {when(p.last_at)}</span></span><button type="button" className="textbtn" disabled={busy} onClick={() => void run(async () => { await call("sort_problem", { p_id: p.id }); return "Removed. It comes back if it happens again."; })} aria-label={`Sorted: ${p.message}`}>Sorted</button></li>)}</ul></> : <p className="lead">None.</p>}</section>
      </>}
    </>
  );
}
