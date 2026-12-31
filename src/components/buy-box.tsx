"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { addToBag } from "@/lib/store";
import type { Piece } from "@/data/shop";
import { Qty } from "./qty";
import { SaveButton } from "./save-button";

export function BuyBox({ slug, name, options, soldOut }: Pick<Piece, "slug" | "name" | "options" | "soldOut">) {
  const [option, setOption] = useState<string>(), [qty, setQty] = useState(1), [msg, setMsg] = useState<"added" | "choose">();
  if (soldOut) return <p className="notice">Sold out. <Link href="/made-to-order">Ask us to make another</Link>.</p>;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (options && !option) { setMsg("choose"); document.getElementById("opt-0")?.focus(); return; }
    addToBag(slug, option, qty); setMsg("added"); setQty(1);
  };
  return (
    <form className="buy" onSubmit={submit}>
      {options && (
        <fieldset aria-describedby="buy-msg">
          <legend>{options.label}</legend>
          <div className="opts">{options.values.map((v, i) => (
            <label key={v}><input id={`opt-${i}`} type="radio" name="option" value={v} checked={option === v} onChange={() => { setOption(v); setMsg(undefined); }} /><span>{v}</span></label>
          ))}</div>
          <Link className="small" href="/help#sizes">Find your size</Link>
        </fieldset>
      )}
      <div className="buy-row"><Qty value={qty} onChange={setQty} name={name} /><button className="btn" type="submit">Add to bag</button><SaveButton slug={slug} name={name} /></div>
      <p id="buy-msg" role="status" className={msg === "choose" ? "error" : "added"}>
        {msg === "added" && <>Added to bag. <Link href="/bag">View bag</Link></>}
        {msg === "choose" && options && `Choose a ${options.label.replace(/ \(.*/, "").toLowerCase()} first.`}
      </p>
    </form>
  );
}
