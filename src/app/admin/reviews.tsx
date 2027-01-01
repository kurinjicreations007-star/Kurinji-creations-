"use client";
import { useState } from "react";
import { Rating } from "@/components/price";
import { db, must } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

type Review = { id: string; author: string; rating: number; title: string | null; body: string | null; status: "pending" | "published" | "hidden"; seller_reply: string | null; created_at: string; products: { name: string } | null };
type Question = { id: string; question: string; answer: string | null; is_hidden: boolean; created_at: string; products: { name: string } | null };
const load = async () => {
  const [r, q] = await Promise.all([db.from("product_reviews").select("id,author,rating,title,body,status,seller_reply,created_at,products(name)").order("created_at", { ascending: false }).limit(200), db.from("product_questions").select("id,question,answer,is_hidden,created_at,products(name)").order("created_at", { ascending: false }).limit(200)]);
  if (r.error ?? q.error) throw r.error ?? q.error;
  const first = (a: boolean, b: boolean) => Number(b) - Number(a);
  return { reviews: (r.data as unknown as Review[]).sort((a, b) => first(a.status === "pending", b.status === "pending")), questions: (q.data as unknown as Question[]).sort((a, b) => first(!a.answer && !a.is_hidden, !b.answer && !b.is_hidden)) };
};
const said = { pending: "Waiting for you", published: "In the shop", hidden: "Hidden" }, day = (d: string) => new Date(d).toLocaleDateString("en-IN", { dateStyle: "medium" });

export function Reviews() {
  const { data, msg, busy, run } = useWork(load, true);
  const review = (r: Review, change: object, text: string) => run(async () => { await must(db.from("product_reviews").update(change).eq("id", r.id).select("id")); return text; });
  const question = (q: Question, change: object, text: string) => run(async () => { await must(db.from("product_questions").update(change).eq("id", q.id).select("id")); return text; });
  return (
    <>
      <h1>Reviews and questions</h1>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Loading reviews…</p> : <>
        <section aria-labelledby="rev-h"><h2 id="rev-h" className="step">Reviews</h2><p className="muted">Only people who received the piece can write one. Show honest reviews even when they are bad; hide only rude, false or private ones.</p>
          {!data.reviews.length ? <p className="lead">No reviews yet.</p> : <ul className="adm-talk">{data.reviews.map((r) => (
            <li key={r.id} aria-label={`Review of ${r.products?.name} by ${r.author}`}><p className="muted">{r.products?.name}. {said[r.status]}.</p><Rating value={r.rating} />{r.title && <h3>{r.title}</h3>}{r.body && <p>{r.body}</p>}<p className="muted">{r.author}, {day(r.created_at)}</p>
              <p className="adm-adds">{r.status !== "published" && <button type="button" className="textbtn" disabled={busy} onClick={() => review(r, { status: "published" }, "The review is in the shop.")}>Show in the shop</button>}{r.status !== "hidden" && <button type="button" className="textbtn" disabled={busy} onClick={() => review(r, { status: "hidden" }, "The review is hidden.")}>Hide</button>}</p>
              <Answer label="Your reply, shown under the review" value={r.seller_reply} busy={busy} save={(v) => review(r, { seller_reply: v }, v ? "Your reply is saved." : "Your reply is removed.")} /></li>))}</ul>}</section>
        <section aria-labelledby="que-h"><h2 id="que-h" className="step">Questions</h2><p className="muted">A question is shown once it has an answer.</p>
          {!data.questions.length ? <p className="lead">No questions yet.</p> : <ul className="adm-talk">{data.questions.map((q) => (
            <li key={q.id} aria-label={`Question about ${q.products?.name}`}><p className="muted">{q.products?.name}. {q.is_hidden ? "Hidden" : q.answer ? "In the shop" : "Waiting for you"}.</p><p>{q.question}</p><p className="muted">{day(q.created_at)}</p>
              <p className="adm-adds"><button type="button" className="textbtn" disabled={busy} onClick={() => question(q, { is_hidden: !q.is_hidden }, q.is_hidden ? "The question is back." : "The question is hidden.")}>{q.is_hidden ? "Show again" : "Hide"}</button></p>
              <Answer label="Your answer" value={q.answer} busy={busy} save={(v) => question(q, { answer: v, answered_at: v ? new Date().toISOString() : null }, v ? "Your answer is saved." : "Your answer is removed.")} /></li>))}</ul>}</section>
      </>}
    </>
  );
}
function Answer({ label, value, busy, save }: { label: string; value: string | null; busy: boolean; save: (v: string | null) => Promise<boolean> }) {
  const [text, setText] = useState(value ?? "");
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(text.trim() || null); }}><div className="field"><label>{label}<textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label></div>{text.trim() !== (value ?? "") && <div><button className="btn" disabled={busy}>Save</button></div>}</form>;
}
