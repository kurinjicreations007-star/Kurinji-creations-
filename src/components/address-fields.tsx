"use client";
import { states, type Delivery } from "@/lib/order";

type Errors = Partial<Record<keyof Delivery, string>>;
/** The address boxes, the same at checkout and in the account. */
export function AddressFields({ d, errors, set, email }: { d: Delivery; errors: Errors; set: (k: keyof Delivery, v: string) => void; email?: boolean }) {
  const aria = (k: keyof Delivery) => ({ id: k, name: k, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `${k}-e` : undefined, value: d[k], onChange: (e: { target: { value: string } }) => set(k, e.target.value) });
  const err = (k: keyof Delivery) => errors[k] && <p className="error" id={`${k}-e`}>{errors[k]}</p>;
  return <>
    <div className="field"><label htmlFor="name">Full name</label><input {...aria("name")} autoComplete="name" maxLength={100} />{err("name")}</div>
    <div className="field"><label htmlFor="phone">Mobile number</label><input {...aria("phone")} autoComplete="tel" type="tel" inputMode="tel" />{err("phone")}</div>
    {email && <div className="field wide"><label htmlFor="email">Email (optional)</label><input {...aria("email")} autoComplete="email" type="email" />{err("email")}</div>}
    <div className="field wide"><label htmlFor="address">House, street and area</label><textarea {...aria("address")} rows={2} maxLength={300} autoComplete="street-address" />{err("address")}</div>
    <div className="field"><label htmlFor="city">Town or city</label><input {...aria("city")} autoComplete="address-level2" maxLength={80} />{err("city")}</div>
    <div className="field"><label htmlFor="pin">PIN code</label><input {...aria("pin")} autoComplete="postal-code" inputMode="numeric" maxLength={6} />{err("pin")}</div>
    <div className="field wide"><label htmlFor="state">State</label><select {...aria("state")} autoComplete="address-level1">{states.map((s) => <option key={s}>{s}</option>)}</select>{err("state")}</div>
  </>;
}
