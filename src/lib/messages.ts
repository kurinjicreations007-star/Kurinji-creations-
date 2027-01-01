import "server-only";
import { after } from "next/server";
import { shop } from "@/data/shop";
import { getDetails } from "./contact";
import { emailBody, emailWords, templates, type Message } from "./message-text";
import { canTakeOrders, rpc, serviceUrl } from "./server";

export const canEmail = () => canTakeOrders() && !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const canWhatsapp = () => canTakeOrders() && !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

/** A failure that may go away by itself, so the message is tried again later. */
class Later extends Error {}
async function send(url: string, token: string, payload: object, headers: Record<string, string> = {}) {
  let res: Response;
  try { res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...headers }, body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(10_000) }); }
  catch { throw new Later("No answer from the service"); }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const why = String(data?.error?.message ?? data?.message ?? `The service answered ${res.status}`);
  throw res.status === 429 || res.status >= 500 ? new Later(why) : new Error(why);
}
async function email(m: Message) {
  const w = emailWords(m), d = await getDetails();
  if (!w) throw new Error("Nothing to say");
  const seller = [d.name, d.address, d.email || `WhatsApp +${shop.whatsapp}`].filter(Boolean).join("\n");
  // The same id twice within a day is sent only once.
  return (await send(`${serviceUrl("RESEND_API_BASE", "https://api.resend.com")}/emails`, process.env.RESEND_API_KEY!, { from: process.env.EMAIL_FROM, to: [m.to], subject: w.subject, ...emailBody(w, seller), ...(d.email && { reply_to: d.email }) }, { "Idempotency-Key": m.id })).id as string;
}
async function whatsapp(m: Message) {
  const t = templates[m.kind];
  if (!t || !m.order) throw new Error("There is no template for this message");
  const parameters = t.values(m, m.order).map((text) => ({ type: "text", text: text.replace(/\s+/g, " ").slice(0, 400) }));
  return (await send(`${serviceUrl("WHATSAPP_API_BASE", "https://graph.facebook.com/v26.0")}/${process.env.WHATSAPP_PHONE_ID}/messages`, process.env.WHATSAPP_TOKEN!, { messaging_product: "whatsapp", to: m.to, type: "template", template: { name: t.name, language: { code: "en" }, components: [{ type: "body", parameters }] } })).messages?.[0]?.id as string;
}

/** Sends what is waiting. Two of these at the same time never take the same message. */
export async function sendWaiting(rounds = 3) {
  const channels = [...(canEmail() ? ["email"] : []), ...(canWhatsapp() ? ["whatsapp"] : [])];
  if (!channels.length) return 0;
  if (canEmail()) await rpc("queue_stock_alerts", {});
  let n = 0;
  for (let i = 0; i < rounds; i++) {
    const list = await rpc<Message[]>("claim_messages", { p_channels: channels, p_max: 10 });
    await Promise.all(list.map(async (m) => {
      try { const ref = await (m.channel === "email" ? email(m) : whatsapp(m)); n++; await rpc("settle_message", { p_id: m.id, p_ok: true, p_ref: ref ?? null }); }
      catch (e) { console.error("Message not sent", m.id, e); await rpc("settle_message", { p_id: m.id, p_ok: false, p_error: e instanceof Error ? e.message : "Failed", p_again: e instanceof Later }); }
    }));
    if (list.length < 10) break;
  }
  return n;
}
/** After the answer has gone out, so nobody waits for a mail service and no order fails because of one. */
export function tellPeople() {
  if (canEmail() || canWhatsapp()) after(() => sendWaiting().catch((e) => console.error("Messages were not sent", e)));
}
