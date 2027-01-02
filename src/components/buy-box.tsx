"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { percentOff, priceFrom, pricesVary, rupees, whatsappLink, type Piece, type Variant } from "@/data/shop";
import { useStore } from "@/lib/store";
import { BackInStock } from "./back-in-stock";
import { putInBag } from "./bag-drawer";
import { Bag } from "./icons";
import { Qty } from "./qty";
import { SaveButton } from "./save-button";

type Pick = { colour?: string; size?: string };
const fits = (v: Variant, p: Pick) => (!p.colour || v.colour === p.colour) && (!p.size || v.size === p.size);

/** `done` is given when this is inside the sheet that opens from a list. */
export function BuyBox({ piece, email, done }: { piece: Piece; email: boolean; done?: () => void }) {
  const { slug, name, variants, sizeLabel } = piece, only = variants.length === 1 ? variants[0] : undefined;
  const [pick, setPick] = useState<Pick>({ colour: only?.colour, size: only?.size }), [qty, setQty] = useState(1), [msg, setMsg] = useState(false), say = useId(), form = useRef<HTMLFormElement>(null), row = useRef<HTMLDivElement>(null), [away, setAway] = useState(false), { count } = useStore();
  const groups = ([["colour", "Colour"], ["size", sizeLabel]] as const).map(([key, label]) => ({ key, label, values: [...new Set(variants.map((v) => v[key]).filter((v): v is string => !!v))] })).filter((g) => g.values.length);
  // A link can open the page with one choice already made, for example from Google or an email.
  useEffect(() => { const v = variants.find((x) => x.id === new URLSearchParams(location.search).get("choice")); if (v?.stock) setPick({ colour: v.colour, size: v.size }); }, [variants]);
  // While any of the button is off the screen or under the bottom menu, a phone shows it at the bottom instead.
  useEffect(() => { if (done || !row.current) return; const o = new IntersectionObserver(([e]) => setAway(e.intersectionRatio < .98), { rootMargin: "-64px 0px -56px", threshold: [0, .98] }); o.observe(row.current); return () => o.disconnect(); }, [done]);
  const gone = variants.filter((v) => !v.stock);
  // Ready once every group that applies to the choice so far has a value.
  const matches = variants.filter((v) => fits(v, pick)), chosen = matches.length === 1 && groups.every((g) => !matches[0][g.key] || pick[g.key]) ? matches[0] : undefined;
  const missing = chosen ? undefined : groups.find((g) => !pick[g.key]);
  const price = chosen?.price ?? priceFrom(piece), stock = chosen?.stock ?? piece.stock, mrp = piece.mrp && piece.mrp > price ? piece.mrp : undefined;
  const choose = (key: keyof Pick, value: string) => {
    const next = { ...pick, [key]: value }, other = key === "colour" ? "size" : "colour";
    // A size that does not come in the new colour is let go, so the customer picks again.
    if (!variants.some((v) => v.stock > 0 && fits(v, next))) next[other] = undefined;
    setPick(next); setQty(1); setMsg(false);
  };
  const what = missing?.label.replace(/ \(.*/, "").toLowerCase(), act = variants.length && what ? `Choose a ${what}` : "Add to bag";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (variants.length && !chosen) { setMsg(true); form.current?.querySelector<HTMLInputElement>(`input[name="${missing?.key}"]:not(:disabled)`)?.focus(); return; }
    setMsg(false); setQty(1); done?.(); putInBag(piece, chosen, qty);
  };
  return (
    <div className="buy"><form ref={form} onSubmit={submit}>
      <p className="price price-big">{!chosen && pricesVary(piece) && "From "}{rupees(price)}{mrp && <> <s><span className="sr">MRP </span>{rupees(mrp)}</s> <span className="off">{chosen ? Math.floor((1 - price / mrp) * 100) : percentOff(piece)}% off</span></>}</p>
      <p className="muted buy-tax">Inclusive of all taxes</p>
      {!piece.stock ? <p className="notice">Sold out. {email ? <>Leave your email below, or </> : <><a href={whatsappLink(`Hello Kurinji Creations, please tell me when the ${name} is back.`)} target="_blank" rel="noopener noreferrer">Ask us to tell you when it is back</a>, or </>}<Link href="/made-to-order">have one made</Link>.</p> : <>
        {groups.map(({ key, label, values }) => (
          <fieldset key={key} aria-describedby={say}>
            <legend>{label}</legend>
            <div className="opts">{values.map((v) => {
              const inStock = variants.some((x) => x[key] === v && x.stock > 0 && (key === "colour" || !pick.colour || x.colour === pick.colour));
              return <label key={v} className={inStock ? undefined : "gone"}><input type="radio" name={key} value={v} disabled={!inStock} checked={pick[key] === v} onChange={() => choose(key, v)} /><span>{v}{!inStock && <span className="sr">, sold out</span>}</span></label>;
            })}</div>
            {key === "size" && <Link className="small" href="/help#sizes">Find your size</Link>}
          </fieldset>
        ))}
        {(chosen || !variants.length) && stock <= piece.low && <p className="few">Only {stock} left</p>}
        <div className="buy-row" ref={row}><Qty value={qty} onChange={setQty} max={stock} name={name} /><button className="btn" type="submit">Add to bag</button><SaveButton slug={slug} name={name} /></div>
        <p id={say} role="status" className="error">{msg && missing && `Choose a ${what} first.`}</p>
        {away && <div className="buy-bar"><p className="price">{!chosen && pricesVary(piece) && "From "}{rupees(price)}</p><button className="btn" type="submit" aria-label={`${act}, ${name}`}>{act}</button><Link className="tool" href="/bag" aria-label={`Bag, ${count} ${count === 1 ? "piece" : "pieces"}`}><Bag />{count > 0 && <span key={count} className="count">{count}</span>}</Link></div>}
      </>}
    </form>
    {email && (!piece.stock ? <BackInStock product={piece.id} gone={gone} /> : gone.length > 0 && <details className="back-more"><summary>Is your choice sold out?</summary><BackInStock product={piece.id} gone={gone} /></details>)}</div>
  );
}
