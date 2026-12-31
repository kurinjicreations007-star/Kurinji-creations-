"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { pay, post, type PayDetails } from "@/lib/pay";
import { emptyBag } from "@/lib/store";

export function PayAgain({ id, token, amount }: { id: string; token: string; amount: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (job: () => Promise<void>) => { setBusy(true); setError(""); try { await job(); } catch (e) { setError((e as Error).message); } setBusy(false); router.refresh(); };
  const payNow = () => run(async () => {
    const a = await post<{ paid?: boolean; pay: PayDetails }>("/api/pay/resume", { id, token }), state = a.paid ? "paid" : await pay(id, token, a.pay);
    if (state !== "closed") emptyBag();
    if (state === "waiting") router.replace(`/order/${id}?token=${token}&waiting=1`);
  });
  return <div className="pay-again">
    <button type="button" className="btn" disabled={busy} onClick={payNow}>{busy ? "One moment…" : `Pay ${amount}`}</button>
    <button type="button" className="textbtn" disabled={busy} onClick={() => run(async () => { await post("/api/pay/release", { id, token }); })}>Cancel this order</button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
/** Looks again every few seconds while a bank is slow, for about five minutes. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => { let n = 0; const t = setInterval(() => { if (++n > 60) clearInterval(t); else router.refresh(); }, 5000); return () => clearInterval(t); }, [router]);
  return null;
}
