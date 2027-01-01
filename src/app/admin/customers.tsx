"use client";
import { useCallback, useState } from "react";
import { rupees } from "@/data/shop";
import type { Tab } from "./admin";
import { db } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

type Customer = { name: string; phone: string; email: string | null; account: boolean; orders: number; spent: number; last: string };
export function Customers({ go }: { go: (t: Tab, find?: string) => void }) {
  const [typed, setTyped] = useState(""), [find, setFind] = useState("");
  const load = useCallback(async () => { const { data, error } = await db.rpc("list_customers", { p_find: find }); if (error) throw error; return data as Customer[]; }, [find]), { data, msg } = useWork(load);
  return (
    <>
      <h1>Customers</h1>
      <form className="adm-search" role="search" onSubmit={(e) => { e.preventDefault(); setFind(typed.trim()); }}><label htmlFor="find-who">Find a customer</label><div className="with-btn"><input id="find-who" type="search" placeholder="Name, mobile or email" value={typed} onChange={(e) => { setTyped(e.target.value); if (!e.target.value) setFind(""); }} /><button className="btn btn-line">Find</button></div></form>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Loading customers…</p> : !data.length ? <p className="lead">{find ? "Nobody matches." : "People who order on the site or create an account appear here."}</p> : <ul className="adm-rows wide-rows">{data.map((c) => (
        <li key={`${c.phone}${c.email}`} aria-label={c.name || c.email || c.phone}>
          <span><strong>{c.name || "No name yet"}</strong><span className="muted"> {[c.phone, c.email, c.account ? "has an account" : "ordered as a guest"].filter(Boolean).join(", ")}</span></span>
          <span className="adm-save"><span>{c.orders ? `${c.orders} ${c.orders === 1 ? "order" : "orders"}, paid ${rupees(c.spent / 100)}` : "No orders yet"}</span>{c.orders > 0 && <button type="button" className="textbtn" aria-label={`Orders from ${c.name}`} onClick={() => go("Orders", c.phone)}>See orders</button>}</span>
        </li>
      ))}</ul>}
      {data?.length === 200 && <p className="muted">Only the latest 200 are shown. Search to find others.</p>}
    </>
  );
}
