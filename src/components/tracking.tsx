"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { choice, choose, isPrivate, page } from "@/lib/track";

const script = (src: string) => { const s = document.createElement("script"); s.async = true; s.src = src; document.head.append(s); };
function start(ga4: string, pixel: string) {
  if (ga4 && !window.gtag) {
    window.dataLayer = window.dataLayer ?? [];
    // Google reads the call exactly as it was made, so this must pass on "arguments" itself.
    window.gtag = function () { window.dataLayer!.push(arguments); }; // eslint-disable-line prefer-rest-params
    window.gtag("js", new Date()); window.gtag("config", ga4, { send_page_view: false, allow_google_signals: false });
    script(`https://www.googletagmanager.com/gtag/js?id=${ga4}`);
  }
  if (pixel && !window.fbq) {
    const q = function (...a: unknown[]) { if (q.callMethod) q.callMethod(...a); else q.queue.push(a); } as unknown as { (...a: unknown[]): void; callMethod?: (...a: unknown[]) => void; queue: unknown[]; push: unknown; loaded: boolean; version: string; disablePushState: boolean };
    // Meta may not watch the address by itself or read forms and buttons.
    q.queue = []; q.push = q; q.loaded = true; q.version = "2.0"; q.disablePushState = true;
    window.fbq = q; (window as unknown as { _fbq: unknown })._fbq = q;
    window.fbq("set", "autoConfig", false, pixel); window.fbq("init", pixel);
    script("https://connect.facebook.net/en_US/fbevents.js");
  }
}
/** Asks once, loads the statistics only after a yes, and keeps them off every private page. */
export function Tracking({ ga4, pixel }: { ga4: string; pixel: string }) {
  const path = usePathname(), [asking, setAsking] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isPrivate(path)) { setAsking(false); return; }
    const said = choice();
    if (said === "yes") { start(ga4, pixel); page(); } else setAsking(said === null);
  }, [path, ga4, pixel]);
  useEffect(() => {
    window.kcAsk = () => { setAsking(true); setTimeout(() => box.current?.focus(), 0); };
    const running = () => !!(window.gtag || window.fbq);
    // Going to a private page is always a fresh page load, which leaves the scripts behind.
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !running() || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank" || a.origin !== location.origin || !isPrivate(a.pathname)) return;
      e.preventDefault(); e.stopPropagation(); location.assign(a.href);
    };
    const back = () => { if (running() && isPrivate(location.pathname)) { if (ga4) (window as unknown as Record<string, boolean>)[`ga-disable-${ga4}`] = true; location.reload(); } };
    document.addEventListener("click", click, true); window.addEventListener("popstate", back, true);
    return () => { document.removeEventListener("click", click, true); window.removeEventListener("popstate", back, true); };
  }, [ga4]);
  const answer = (v: "yes" | "no") => {
    const was = choice(); choose(v); setAsking(false);
    if (v === "yes") { start(ga4, pixel); page(); } else if (was === "yes") location.reload();
  };
  if (!asking) return null;
  const who = [ga4 && "Google", pixel && "Meta"].filter(Boolean).join(" and ");
  return (
    <div className="ask-stats" role="region" aria-label="Visitor statistics" ref={box} tabIndex={-1}>
      <p>May {who} count your visit, so we can see which pieces people like? The shop works the same either way. <Link href="/privacy#statistics">What they see</Link></p>
      <div><button type="button" className="btn btn-line" onClick={() => answer("no")}>No, thank you</button><button type="button" className="btn btn-line" onClick={() => answer("yes")}>Yes, allow</button></div>
    </div>
  );
}
export const StatsChoice = () => <button type="button" className="foot-btn" onClick={() => window.kcAsk?.()}>Visitor statistics</button>;
