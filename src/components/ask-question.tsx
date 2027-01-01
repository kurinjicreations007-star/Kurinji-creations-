"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { account, explain, signedInHere } from "@/lib/account";

/** Only people with an account can ask, so that questions are not filled by machines. */
export function AskQuestion({ id, name }: { id: string; name: string }) {
  const [mine, setMine] = useState<boolean>(), [msg, setMsg] = useState<{ text: string; bad?: boolean }>(), [busy, setBusy] = useState(false);
  useEffect(() => setMine(signedInHere()), []);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, question = String(new FormData(form).get("question")).trim();
    if (question.length < 5) { setMsg({ text: "Write your question first.", bad: true }); return; }
    setBusy(true);
    try { const { error } = await (await account()).rpc("ask_question", { p_product: id, p_question: question }); if (error) throw error; form.reset(); setMsg({ text: "Thank you. Your question appears here once we answer it." }); } catch (x) { setMsg({ text: explain(x), bad: true }); }
    setBusy(false);
  };
  if (!mine) return <p className="muted">{mine === false && <><Link href="/account">Sign in</Link> to ask a question about the {name}.</>}</p>;
  return (
    <form className="stack ask" onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="question">Ask about the {name}</label><textarea id="question" name="question" rows={2} maxLength={300} /></div>
      <div><button className="btn btn-line" disabled={busy}>Send question</button></div>
      <p role="status" className={msg?.bad ? "error" : undefined}>{msg?.text}</p>
    </form>
  );
}
