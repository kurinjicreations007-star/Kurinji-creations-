"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AddressFields } from "@/components/address-fields";
import { customer, explain } from "@/lib/account";
import { placeOf, rowOf, type AddressRow } from "@/lib/address";
import { check, type Delivery } from "@/lib/order";

const blank: Delivery = { name: "", phone: "", email: "", address: "", city: "", state: "Tamil Nadu", pin: "", note: "" };

export function Addresses({ db }: { db: SupabaseClient }) {
  const [list, setList] = useState<AddressRow[]>(), [edit, setEdit] = useState<{ id?: string; d: Delivery }>(), [errors, setErrors] = useState<ReturnType<typeof check>>({}), [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const read = useCallback(async () => setList((await customer())?.addresses ?? []), []);
  const fail = (e: unknown) => setMsg({ text: explain(e), bad: true });
  useEffect(() => { read().catch(fail); }, [read]);
  const open = (d: Delivery, id?: string) => { setEdit({ d, id }); setErrors({}); setMsg(undefined); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!edit) return;
    const wrong = check(edit.d); setErrors(wrong);
    const first = (["name", "phone", "address", "city", "pin", "state"] as const).find((k) => wrong[k]); if (first) return document.getElementById(first)?.focus();
    try {
      const row = rowOf(edit.d), { data, error } = await (edit.id ? db.from("addresses").update(row).eq("id", edit.id) : db.from("addresses").insert(row)).select("id");
      if (error) throw error; if (!data.length) throw { code: "42501" };
      await read(); setEdit(undefined); setMsg({ text: "Address saved." });
    } catch (x) { fail(x); }
  };
  const remove = async (a: AddressRow) => { if (!confirm(`Remove the address in ${a.city}?`)) return; const { error } = await db.from("addresses").delete().eq("id", a.id); if (error) return fail(error); await read().catch(fail); setMsg({ text: "Address removed." }); };
  const status = <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>;
  if (edit) return <>{status}<h2 className="step">{edit.id ? "Change address" : "New address"}</h2><form className="fields adm-form" onSubmit={save} noValidate><AddressFields d={edit.d} errors={errors} set={(k, v) => { setEdit({ ...edit, d: { ...edit.d, [k]: v } }); if (errors[k]) setErrors({ ...errors, [k]: undefined }); }} /><div className="wide adm-save"><button className="btn">Save address</button><button type="button" className="textbtn" onClick={() => setEdit(undefined)}>Cancel</button></div></form></>;
  return (
    <>{status}
      {!list ? !msg && <p className="muted">Loading your addresses…</p> : <>
        {list.length ? <ul className="acc-places">{list.map((a) => <li key={a.id}><address>{a.name}<br />{a.address}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</address><p className="sign-more"><button type="button" className="textbtn" aria-label={`Change the address in ${a.city}`} onClick={() => open({ ...blank, ...placeOf(a) }, a.id)}>Change</button><button type="button" className="textbtn" aria-label={`Remove the address in ${a.city}`} onClick={() => remove(a)}>Remove</button></p></li>)}</ul> : <p className="lead">Keep an address here and checkout fills it in for you.</p>}
        <button type="button" className="btn btn-line" onClick={() => open(blank)}>Add an address</button></>}
    </>
  );
}
