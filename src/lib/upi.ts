/** The shop's own UPI account, from Delivery and payment in the admin. */
export type Upi = { enabled: boolean; id: string; name: string };
export const upiOk = (id: string) => /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i.test(id);
/** Opens a UPI app, or becomes a QR code, with the account, amount and order already filled in. */
export const upiLink = (u: Pick<Upi, "id" | "name">, paise?: number, note?: string) => `upi://pay?pa=${u.id}&pn=${encodeURIComponent(u.name)}${paise ? `&am=${(paise / 100).toFixed(2)}` : ""}&cu=INR${note ? `&tn=${encodeURIComponent(note)}` : ""}`;
