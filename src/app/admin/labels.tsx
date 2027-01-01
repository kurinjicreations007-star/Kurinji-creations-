"use client";
import { useEffect, useState } from "react";
import { rupees } from "@/data/shop";
import { db } from "./db";
import type { Order } from "./orders";

type From = { name: string; address: string; state: string };
/** One address label for each order, on a page of its own. */
export function Labels({ orders, back }: { orders: Order[]; back: () => void }) {
  const [from, setFrom] = useState<From>();
  useEffect(() => { void db.from("store_settings").select("value").eq("key", "business").limit(1).then(({ data }) => setFrom(data?.[0]?.value as From)); }, []);
  return (
    <>
      <div className="no-print"><h1>Address labels</h1>
        {from && !from.address && <p className="notice">Your own address is missing. Add it under Delivery and payment, so that parcels can come back to you.</p>}
        <p className="adm-save"><button type="button" className="btn" onClick={() => window.print()}>Print</button><button type="button" className="textbtn" onClick={back}>Back to orders</button></p></div>
      <div className="labels">{orders.map((o) => { const live = o.store_order_items.filter((i) => i.status !== "cancelled"); return (
        <article key={o.id} aria-label={`Label for order ${o.order_number}`}>
          <p className="label-pay">{o.payment_status === "cod_due" ? `Cash on delivery: collect ${rupees(o.total_paise / 100)}` : "Paid. Do not collect money."}</p>
          <div><h2>To</h2><p className="label-to">{o.customer_name}<br />{o.address?.split("\n").map((l) => <span key={l}>{l}<br /></span>)}Phone {o.phone}</p></div>
          <div><h2>From</h2><p>{from?.name}{from?.address && <><br />{from.address}</>}{from?.address && from.state && <><br />{from.state}</>}</p></div>
          <p>Order {o.order_number}, {new Date(o.created_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}. {live.reduce((n, i) => n + i.quantity, 0)} {live.reduce((n, i) => n + i.quantity, 0) === 1 ? "piece" : "pieces"}.</p>
        </article>
      ); })}</div>
    </>
  );
}
