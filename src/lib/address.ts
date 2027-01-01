import { phoneDigits, type Delivery } from "./order";

export type AddressRow = { id: string; name: string; phone: string; address: string; city: string; state: string; pincode: string };
export type Place = Pick<Delivery, "name" | "phone" | "address" | "city" | "state" | "pin">;
export const rowOf = (d: Place) => ({ name: d.name.trim(), phone: phoneDigits(d.phone), address: d.address.trim(), city: d.city.trim(), state: d.state, pincode: d.pin.trim() });
export const placeOf = ({ pincode, name, phone, address, city, state }: AddressRow): Place => ({ name, phone, address, city, state, pin: pincode });
export const samePlace = (a: AddressRow, d: Place) => { const b = rowOf(d); return (Object.keys(b) as (keyof typeof b)[]).every((k) => a[k].toLowerCase() === b[k].toLowerCase()); };
