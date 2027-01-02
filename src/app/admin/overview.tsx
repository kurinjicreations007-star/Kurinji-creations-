"use client";
import { useCallback, useState, type KeyboardEvent, type PointerEvent } from "react";
import { rupees } from "@/data/shop";
import type { Tab } from "./admin";
import { db } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

type Day = { day: string; sales: number; orders: number };
type Report = {
  days: Day[]; before: { sales: number; orders: number }; refunded: number; visits: Partial<Record<"visit" | "bag" | "checkout" | "whatsapp", number>>; unpaid: number;
  top: { name: string; pieces: number; sales: number }[]; low: { name: string; choice: string | null; left: number }[]; low_count: number; todo: { upi?: number; pack: number; returns: number; refunds: number; reviews: number; questions: number };
};
const ranges = { 7: "7 days", 30: "30 days", 90: "90 days" } as const, money = (p: number) => rupees(Math.round(p / 100));
const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const change = (now: number, before: number, days: number) => (before ? `${now >= before ? "Up" : "Down"} ${Math.abs(Math.round((now / before - 1) * 100))}% on the ${days} days before` : now ? `None in the ${days} days before` : "");

export function Overview({ go }: { go: (t: Tab) => void }) {
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const load = useCallback(async () => { const { data, error } = await db.rpc("shop_report", { p_days: range }); if (error) throw error; return data as Report; }, [range]), { data: r, msg } = useWork(load);
  const sales = r?.days.reduce((n, d) => n + d.sales, 0) ?? 0, orders = r?.days.reduce((n, d) => n + d.orders, 0) ?? 0, v = r?.visits ?? {};
  const todo: [number, string, Tab][] = r ? [[r.todo.upi ?? 0, count(r.todo.upi ?? 0, "UPI payment to check", "UPI payments to check"), "Orders"], [r.todo.pack, count(r.todo.pack, "order to pack or send", "orders to pack or send"), "Orders"], [r.todo.returns, count(r.todo.returns, "return to answer", "returns to answer"), "Orders"], [r.todo.refunds, count(r.todo.refunds, "refund to send", "refunds to send"), "Orders"], [r.todo.reviews, count(r.todo.reviews, "review to read", "reviews to read"), "Reviews"], [r.todo.questions, count(r.todo.questions, "question to answer", "questions to answer"), "Reviews"], [r.low_count, count(r.low_count, "piece low in stock", "pieces low in stock"), "Stock"]] : [];
  const waiting = todo.filter(([n]) => n > 0), steps: [string, number][] = [["Visited the shop", v.visit ?? 0], ["Added to the bag", v.bag ?? 0], ["Opened checkout", v.checkout ?? 0], ["Wrote an order on WhatsApp", v.whatsapp ?? 0], ["Ordered on the site", orders]], most = Math.max(1, ...steps.map(([, n]) => n));
  return (
    <>
      <h1>Overview</h1>
      <Status msg={msg} />
      {!r ? !msg && <p className="muted">Adding up…</p> : <>
        <section aria-labelledby="todo-h"><h2 id="todo-h" className="step">Waiting for you</h2>{waiting.length ? <ul className="adm-rows">{waiting.map(([, text, tab]) => <li key={text}><button type="button" className="textbtn" onClick={() => go(tab)}>{text}</button></li>)}</ul> : <p className="lead">Nothing right now.</p>}</section>
        <div className="chips" role="group" aria-label="Time">{([7, 30, 90] as const).map((n) => <button key={n} type="button" aria-pressed={n === range} onClick={() => setRange(n)}>{ranges[n]}</button>)}</div>
        <dl className="figures">
          <div><dt>Sales</dt><dd>{money(sales)}</dd><dd className="muted">{change(sales, r.before.sales, range)}</dd></div>
          <div><dt>Orders</dt><dd>{orders.toLocaleString("en-IN")}</dd><dd className="muted">{change(orders, r.before.orders, range)}</dd></div>
          <div><dt>Average order</dt><dd>{orders ? money(sales / orders) : "None yet"}</dd></div>
          <div><dt>Visits that became orders</dt><dd>{v.visit ? `${Math.min(100, (orders / v.visit) * 100).toFixed(1)}%` : "No visits yet"}</dd></div>
          <div><dt>Refunded</dt><dd>{money(r.refunded)}</dd></div>
        </dl>
        <Sales days={r.days} weekly={range === 90} />
        <div className="adm-two">
          <section aria-labelledby="way-h"><h2 id="way-h" className="step">From visit to order</h2><ul className="bars">{steps.map(([name, n]) => <li key={name}><span>{name}</span><span>{n.toLocaleString("en-IN")}</span>{n > 0 && <i style={{ width: `${(n / most) * 100}%` }} />}</li>)}</ul>
            <p className="muted">Each browser is counted once a day.{r.unpaid > 0 && ` ${count(r.unpaid, "order was", "orders were")} started but never paid.`}{(v.checkout ?? 0) > orders + (v.whatsapp ?? 0) && ` ${count((v.checkout ?? 0) - orders - (v.whatsapp ?? 0), "person", "people")} left at checkout.`}</p></section>
          <section aria-labelledby="top-h"><h2 id="top-h" className="step">Most sold</h2>{r.top.length ? <ol className="adm-rows">{r.top.map((t) => <li key={t.name}><span>{t.name}</span><span>{t.pieces} sold, {money(t.sales)}</span></li>)}</ol> : <p className="muted">Orders placed on the site are counted here. Orders by WhatsApp are not.</p>}</section>
          <section aria-labelledby="low-h"><h2 id="low-h" className="step">Low in stock</h2>{r.low.length ? <ul className="adm-rows">{r.low.map((l) => <li key={l.name + l.choice}><span>{l.name}{l.choice && `, ${l.choice}`}</span><span>{l.left ? `${l.left} left` : "Sold out"}</span></li>)}</ul> : <p className="muted">Everything is well stocked.</p>}</section>
        </div>
      </>}
    </>
  );
}

/** Sales in columns. Point, tap or use the arrow keys to read one; the table holds them all. */
function Sales({ days, weekly }: { days: Day[]; weekly: boolean }) {
  const [at, setAt] = useState<number>();
  const list = weekly ? days.reduce<(Day & { to: string })[]>((w, d, i) => { if ((days.length - i) % 7 === 0 || !w.length) w.push({ ...d, to: d.day }); else { const l = w[w.length - 1]; l.sales += d.sales; l.orders += d.orders; l.to = d.day; } return w; }, []) : days.map((d) => ({ ...d, to: d.day }));
  const top = Math.max(...list.map((d) => d.sales)), step = 10 ** Math.floor(Math.log10(Math.max(top, 100))), high = [1, 2, 5, 10].map((n) => n * step).find((n) => n >= top) ?? top, name = (d: Day & { to: string }) => (d.to === d.day ? date(d.day) : `${date(d.day)} to ${date(d.to)}`);
  const point = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.min(list.length - 1, Math.max(0, Math.floor(((e.clientX - b.left) / b.width) * list.length)))); };
  const key = (e: KeyboardEvent) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); setAt(Math.min(list.length - 1, Math.max(0, (at ?? (by > 0 ? -1 : list.length)) + by))); } };
  const d = at === undefined ? undefined : list[at];
  return (
    <section className="chart" aria-labelledby="sales-h"><h2 id="sales-h" className="step">Sales {weekly ? "each week" : "each day"}</h2>
      {!top ? <p className="muted">No sales in this time.</p> : <>
        <p role="status" className="chart-say">{d ? <><strong>{money(d.sales)}</strong> {name(d)}, {count(d.orders, "order", "orders")}</> : <span className="muted">Touch a column to see its figures.</span>}</p>
        <div className="plot"><span>{money(high)}</span><span>{money(high / 2)}</span>
          <div tabIndex={0} role="group" aria-label={`Sales ${weekly ? "each week" : "each day"}. Use the left and right arrow keys.`} onKeyDown={key} onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(undefined); }}>{list.map((x, i) => <i key={x.day} className={i === at ? "on" : undefined}><b style={{ height: `${(x.sales / high) * 100}%` }} /></i>)}</div>
          <p><span>{date(list[0].day)}</span><span>{date(list[list.length - 1].to)}</span></p></div>
        <details><summary>See as a table</summary><div className="tables"><table><thead><tr><th scope="col">{weekly ? "Week" : "Day"}</th><th scope="col">Sales</th><th scope="col">Orders</th></tr></thead><tbody>{[...list].reverse().map((x) => <tr key={x.day}><th scope="row">{name(x)}</th><td>{money(x.sales)}</td><td>{x.orders}</td></tr>)}</tbody></table></div></details>
      </>}
    </section>
  );
}
