"use client";
import { useState, type FormEvent } from "react";
import type { HomeText } from "@/lib/home";
import { db, must, removePhotos, say, uploadPhoto } from "./db";
import { Status } from "./status";
import { useWork } from "./use-work";

type Banner = { id: string; title: string; body: string | null; image_url: string; link: string; button: string; starts_on: string | null; ends_on: string | null; is_active: boolean; sort_order: number };
type Place = { to: string; name: string };
const load = async () => {
  const [home, banners, cats, products] = await Promise.all([db.from("store_settings").select("value").eq("key", "home").limit(1), db.from("banners").select("*").order("sort_order").order("created_at"), db.from("product_categories").select("slug,name").order("name"), db.from("products").select("slug,name").eq("approval_status", "approved").order("name")]);
  const error = home.error ?? banners.error ?? cats.error ?? products.error; if (error) throw error;
  const places: Place[] = [{ to: "/shop", name: "All pieces" }, { to: "/shop?sort=new", name: "Newest pieces" }, { to: "/made-to-order", name: "Made to order" }, ...cats.data!.map((c) => ({ to: `/shop?type=${c.slug}`, name: c.name })), ...products.data!.map((p) => ({ to: `/piece/${p.slug}`, name: p.name }))];
  return { text: home.data![0]?.value as HomeText, banners: banners.data as Banner[], places };
};
const on = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "UTC" });

export function HomePage() {
  const { data, msg, busy, run } = useWork(load, true), [fresh, setFresh] = useState(0);
  const saveText = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "").trim();
    void run(async () => { if (!v("headline")) throw say("Enter a heading."); await must(db.from("store_settings").update({ value: { headline: v("headline"), text: v("text"), announcement: v("announcement") }, updated_at: new Date().toISOString() }).eq("key", "home").select("key")); return "The home page is saved."; });
  };
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "").trim(), file = f.get("picture") as File;
    void run(async () => {
      if (v("title").length < 2) throw say("Enter a title for the banner.");
      if (!file?.size) throw say("Choose a picture for the banner.");
      if (v("from") && v("until") && v("until") < v("from")) throw say("The last day is before the first day.");
      const image_url = await uploadPhoto(file);
      try { await must(db.from("banners").insert({ title: v("title"), body: v("body") || null, button: v("button") || "Shop now", link: v("link"), starts_on: v("from") || null, ends_on: v("until") || null, image_url, sort_order: (data?.banners.at(-1)?.sort_order ?? 0) + 1 }).select("id")); } catch (x) { await removePhotos([image_url]); throw x; }
      return `The banner “${v("title")}” is saved.`;
    }).then((ok) => { if (ok) setFresh((n) => n + 1); });
  };
  return (
    <>
      <h1>Home page</h1>
      <Status msg={msg} />
      {!data ? !msg && <p className="muted">Loading the home page…</p> : <>
        <form className="adm-form stack" onSubmit={saveText} noValidate>
          <div className="field"><label htmlFor="headline">Heading under the logo</label><input id="headline" name="headline" maxLength={80} defaultValue={data.text?.headline} /></div>
          <div className="field"><label htmlFor="text">Text under the heading</label><textarea id="text" name="text" rows={2} maxLength={240} defaultValue={data.text?.text} /></div>
          <div className="field"><label htmlFor="announcement">Message at the top of every page (optional)</label><input id="announcement" name="announcement" maxLength={120} defaultValue={data.text?.announcement} aria-describedby="ann-n" /><p className="muted" id="ann-n">For example, when you are away or have an offer. Leave it empty for none.</p></div>
          <div><button className="btn" disabled={busy}>Save</button></div>
        </form>
        <section className="adm-form" aria-labelledby="ban-h"><h2 id="ban-h">Banners</h2><p className="lead">Pictures with a link, shown below the logo.</p>
          {data.banners.length > 0 && <ul className="adm-banners">{data.banners.map((b, i) => <li key={b.id} aria-label={b.title}>
            <img src={b.image_url} alt="" loading="lazy" /><div><h3>{b.title}</h3><p className="muted">Goes to {data.places.find((p) => p.to === b.link)?.name ?? b.link}{b.starts_on && `, from ${on(b.starts_on)}`}{b.ends_on && `, until ${on(b.ends_on)}`}</p>
              <label className="adm-check"><input type="checkbox" checked={b.is_active} disabled={busy} onChange={() => run(async () => { await must(db.from("banners").update({ is_active: !b.is_active }).eq("id", b.id).select("id")); return `“${b.title}” is ${b.is_active ? "off" : "on"}.`; })} />Show it</label>
              <p className="adm-adds">{i > 0 && <button type="button" className="textbtn" disabled={busy} aria-label={`Show ${b.title} first`} onClick={() => run(async () => { await must(db.from("banners").update({ sort_order: data.banners[0].sort_order - 1 }).eq("id", b.id).select("id")); return `“${b.title}” is now first.`; })}>Show first</button>}
                <button type="button" className="textbtn" disabled={busy} aria-label={`Delete ${b.title}`} onClick={() => { if (confirm(`Delete the banner “${b.title}”?`)) void run(async () => { await must(db.from("banners").delete().eq("id", b.id).select("id")); await removePhotos([b.image_url]); return `“${b.title}” is deleted.`; }); }}>Delete</button></p></div></li>)}</ul>}
          <form key={fresh} className="fields" onSubmit={add} noValidate><h3 className="wide">Add a banner</h3>
            <div className="field"><label htmlFor="title">Title</label><input id="title" name="title" maxLength={80} /></div><div className="field"><label htmlFor="body">A few words (optional)</label><input id="body" name="body" maxLength={200} /></div>
            <div className="field wide"><label htmlFor="picture">Picture</label><input id="picture" name="picture" type="file" accept="image/*" aria-describedby="pic-n" /><p className="muted" id="pic-n">A wide photo works best. Words are added by the site, so the picture needs none.</p></div>
            <div className="field"><label htmlFor="link">Where it goes</label><select id="link" name="link">{data.places.map((p) => <option key={p.to} value={p.to}>{p.name}</option>)}</select></div><div className="field"><label htmlFor="button">Words on the button</label><input id="button" name="button" maxLength={40} defaultValue="Shop now" /></div>
            <div className="field"><label htmlFor="from">First day (optional)</label><input id="from" name="from" type="date" /></div><div className="field"><label htmlFor="until">Last day (optional)</label><input id="until" name="until" type="date" /></div>
            <div className="wide"><button className="btn btn-line" disabled={busy}>{busy ? "Saving…" : "Add banner"}</button></div></form></section>
      </>}
    </>
  );
}
