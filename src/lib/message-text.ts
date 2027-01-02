import { rupees, shop } from "@/data/shop";

type OrderInfo = { id: string; token: string; number: number; name: string; address: string; total_paise: number; discount_paise: number; shipping_paise: number; cod_fee_paise: number; method: string; payment: string; items: { name: string; choice: string | null; quantity: number; paise: number }[] };
export type Message = { id: string; kind: string; channel: "email" | "whatsapp"; to: string; data: Record<string, string | number | null>; order: OrderInfo | null };
const money = (p: number) => rupees(p / 100);
const first = (o: OrderInfo) => o.name.trim().split(/\s+/)[0];
const link = (o: OrderInfo) => `${shop.url}/order/${o.id}?token=${o.token}`;

/** What each email says. Null when the message no longer makes sense. */
export function emailWords({ kind, data, order: o }: Message): { subject: string; lines: string[]; rows?: [string, string][]; button?: [string, string] } | null {
  const see: [string, string] | undefined = o ? ["See your order", link(o)] : undefined;
  if (kind === "back") return { subject: `${data.name} is back in stock`, lines: [`You asked us to tell you when ${data.name}${data.choice ? ` (${data.choice})` : ""} is back. It is in stock now.`, "We have only a few of each piece, and we cannot hold one for you. This is the only email we send about it."], button: ["See the piece", `${shop.url}/piece/${data.slug}${data.variant ? `?choice=${data.variant}` : ""}`] };
  if (kind === "shop_problem") return { subject: "Something went wrong on the shop", lines: ["A page or an order on your shop failed today. Open Shop health in the admin to see what happened.", "You get at most one of these emails a day."], button: ["Open the admin", `${shop.url}/admin`] };
  if (!o) return null;
  const hello = `Hello ${first(o)},`;
  switch (kind) {
    case "placed": return {
      subject: `We have your order ${o.number}`, lines: [hello, `Thank you for your order. ${o.method === "cod" ? `Please keep ${money(o.total_paise)} ready for when the parcel arrives.` : "Your payment has arrived."} We will write again when we send it.`, `Deliver to: ${o.name}, ${o.address.replace(/\n/g, ", ")}`],
      rows: [...o.items.map((i): [string, string] => [`${i.quantity} × ${i.name}${i.choice ? `, ${i.choice}` : ""}`, money(i.paise)]), ...(o.discount_paise ? [["Discount", `−${money(o.discount_paise)}`] as [string, string]] : []), ["Delivery", o.shipping_paise ? money(o.shipping_paise) : "Free"], ...(o.cod_fee_paise ? [["Cash on delivery", money(o.cod_fee_paise)] as [string, string]] : []), [o.method === "cod" ? "Pay on delivery" : "Paid", money(o.total_paise)]], button: see,
    };
    case "sent": return { subject: `Your order ${o.number} is on its way`, lines: [hello, `We have sent your order with ${data.courier}. The tracking number is ${data.tracking}.`, ...(data.url ? [`Track the parcel: ${data.url}`] : [])], button: see };
    case "delivered": return { subject: `Your order ${o.number} was delivered`, lines: [hello, "Your parcel has been delivered. We hope you enjoy wearing it.", "If something is not right, or you did not receive it, reply to this email or write to us on WhatsApp."], button: see };
    case "cancelled": return { subject: `Your order ${o.number} is cancelled`, lines: [hello, `Your order is cancelled.${["paid", "partially_refunded"].includes(o.payment) ? " We will refund what you paid, and write again when the money is sent." : ["refunded"].includes(o.payment) ? "" : " You were not charged."}`], button: see };
    case "refunded": return { subject: `Your refund for order ${o.number}`, lines: [hello, `We have sent back ${money(Number(data.amount_paise))}. Your bank may take a few days to show it.`], button: see };
    case "return_approved": return { subject: `Your return for order ${o.number} is accepted`, lines: [hello, `You can send back ${data.piece}.`, ...(data.note ? [String(data.note)] : []), "Write to us on WhatsApp if you need help with sending it."], button: see };
    case "return_declined": return { subject: `About your return for order ${o.number}`, lines: [hello, `We cannot accept the return of ${data.piece}.`, ...(data.note ? [`Reason: ${data.note}`] : []), "If you do not agree, reply to this email."], button: see };
    case "unpaid": return { subject: `Your order ${o.number} was not paid`, lines: [hello, ...(o.method === "upi" ? ["You started an order but we did not get a payment number, so we cancelled it.", "If you did pay, open your order and enter the 12-digit number from your UPI app."] : ["You started an order but the payment was not finished, so we cancelled it. You were not charged."]), "If you still want these pieces, order them again while they are in stock. If the payment did not work, write to us on WhatsApp. We will not remind you again."], rows: o.items.map((i) => [`${i.quantity} × ${i.name}${i.choice ? `, ${i.choice}` : ""}`, money(i.paise)]), button: o.method === "upi" ? see : ["Go to the shop", `${shop.url}/shop`] };
    case "upi_missing": return { subject: `We could not find your payment for order ${o.number}`, lines: [hello, "We looked for your UPI payment in our account but could not find it, so we cancelled the order.", "If you did pay, open your order and check the 12-digit number, or send us a picture of the payment on WhatsApp."], button: see };
    case "shop_upi": return { subject: `Check a UPI payment of ${money(o.total_paise)}, order ${o.number}`, lines: [`${o.name} says they paid ${money(o.total_paise)} by UPI.`, "Find the payment in your own UPI or bank app, then confirm the order. Do not send it before that."], button: ["Open the orders", `${shop.url}/admin`] };
    case "shop_order": return { subject: `New order ${o.number}: ${money(o.total_paise)}`, lines: [`${o.name} has ordered ${o.items.map((i) => `${i.quantity} × ${i.name}${i.choice ? ` (${i.choice})` : ""}`).join(", ")}.`, o.method === "cod" ? "They pay in cash on delivery." : "It is paid."], button: ["Open the orders", `${shop.url}/admin`] };
    case "shop_return": return { subject: `Return asked for, order ${o.number}`, lines: [`${o.name} wants to return or exchange a piece from order ${o.number}.`], button: ["Open the orders", `${shop.url}/admin`] };
    default: return null;
  }
}

/** The WhatsApp templates. Meta approves the wording first, so these words must match the approved ones. The admin shows them for copying. */
export const templates: Record<string, { name: string; text: string; values: (m: Message, o: OrderInfo) => string[] }> = {
  placed: { name: "order_placed", text: "Hello {{1}}, we have your order {{2}} for {{3}}. We will write again when we send it. You can see it here: {{4}} Thank you from Kurinji Creations.", values: (_, o) => [first(o), String(o.number), money(o.total_paise), link(o)] },
  sent: { name: "order_sent", text: "Hello {{1}}, your order {{2}} is on its way with {{3}}, tracking number {{4}}. You can see it here: {{5}} Thank you from Kurinji Creations.", values: (m, o) => [first(o), String(o.number), String(m.data.courier), String(m.data.tracking), link(o)] },
  delivered: { name: "order_delivered", text: "Hello {{1}}, your order {{2}} was delivered. If something is not right, reply to this message. Thank you from Kurinji Creations.", values: (_, o) => [first(o), String(o.number)] },
  cancelled: { name: "order_cancelled", text: "Hello {{1}}, your order {{2}} is cancelled. If you paid for it, we will refund you. You can see it here: {{3}} Thank you from Kurinji Creations.", values: (_, o) => [first(o), String(o.number), link(o)] },
  refunded: { name: "order_refunded", text: "Hello {{1}}, we have sent back {{2}} for your order {{3}}. Your bank may take a few days to show it. Thank you from Kurinji Creations.", values: (m, o) => [first(o), money(Number(m.data.amount_paise)), String(o.number)] },
};

const safe = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The email itself, as plain text and as a simple page that every mail program can show. */
export function emailBody(w: NonNullable<ReturnType<typeof emailWords>>, seller: string) {
  const text = [...w.lines, ...(w.rows?.map(([a, b]) => `${a}: ${b}`) ?? []), ...(w.button ? [`${w.button[0]}: ${w.button[1]}`] : []), seller].join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f3f6fd;color:#010511;font:16px/1.6 Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:24px 20px"><p style="font-size:20px;color:#1b45b8;margin:0 0 20px">${safe(shop.name)}</p><div style="background:#fff;padding:24px">${w.lines.map((l) => `<p style="margin:0 0 16px">${safe(l)}</p>`).join("")}${w.rows ? `<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 20px">${w.rows.map(([a, b]) => `<tr><td style="padding:8px 0;border-top:1px solid #d5dcec">${safe(a)}</td><td style="padding:8px 0;border-top:1px solid #d5dcec;text-align:right;white-space:nowrap">${safe(b)}</td></tr>`).join("")}</table>` : ""}${w.button ? `<p style="margin:0"><a href="${safe(w.button[1])}" style="display:inline-block;background:#1b45b8;color:#fff;padding:12px 20px;text-decoration:none">${safe(w.button[0])}</a></p>` : ""}</div><p style="font-size:13px;color:#4a5570;margin:20px 0 0">${safe(seller).replace(/\n/g, "<br>")}</p></div></body></html>`;
  return { text, html };
}
