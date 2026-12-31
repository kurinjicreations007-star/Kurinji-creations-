"use client";
import { useState, type FormEvent } from "react";
import { typesOf, whatsappLink } from "@/data/shop";
import { usePieces } from "@/components/pieces-provider";

export function RequestForm() {
  const pieces = usePieces();
  const [error, setError] = useState(false), [url, setUrl] = useState<string>();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "").trim();
    if (v("idea").length < 5) { setError(true); document.getElementById("idea")?.focus(); return; }
    setError(false);
    const link = whatsappLink(["Hello Kurinji Creations, I would like a piece made to order.", "", `Type: ${v("type")}`, `Idea: ${v("idea")}`, v("budget") && `Budget: ${v("budget")}`, v("when") && `Needed by: ${v("when")}`].filter((x, i) => x || i === 1).join("\n"));
    setUrl(link); window.open(link, "_blank", "noopener,noreferrer");
  };
  return (
    <form className="fields" onSubmit={submit} noValidate>
      <div className="field wide"><label htmlFor="type">Type of piece</label><select id="type" name="type">{typesOf(pieces).map((c) => <option key={c.slug}>{c.name}</option>)}<option>A matching set</option><option>Something else</option></select></div>
      <div className="field wide"><label htmlFor="idea">Your idea</label><textarea id="idea" name="idea" rows={4} maxLength={800} aria-invalid={error} aria-describedby={error ? "idea-e" : undefined} />{error && <p className="error" id="idea-e">Describe the piece in a few words.</p>}</div>
      <div className="field"><label htmlFor="budget">Budget (optional)</label><input id="budget" name="budget" maxLength={60} /></div>
      <div className="field"><label htmlFor="when">Needed by (optional)</label><input id="when" name="when" maxLength={60} /></div>
      <div className="wide"><button className="btn" type="submit">Write my request in WhatsApp</button><p role="status" className="added">{url && <>Press send in WhatsApp so it reaches us. <a href={url} target="_blank" rel="noopener noreferrer">Open WhatsApp again</a></>}</p></div>
    </form>
  );
}
