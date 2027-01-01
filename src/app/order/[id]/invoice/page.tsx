import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { rupees } from "@/data/shop";
import { invoiceLines, type InvoiceData } from "@/lib/invoice";
import { admin, HttpError, openOrder } from "@/lib/server";
import { Print } from "./print";

export const metadata: Metadata = { title: "Invoice", robots: { index: false }, referrer: "no-referrer" };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> };
const money = (p: number) => rupees(p / 100), lines = (s: string) => s.split("\n").map((l) => <span key={l}>{l}<br /></span>);

export default async function InvoicePage({ params, searchParams }: Props) {
  let o;
  try { o = await openOrder((await params).id, (await searchParams).token); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  const [inv] = await admin<{ number: string; issued_at: string; data: InvoiceData }[]>(`invoices?order_id=eq.${o.id}&select=number,issued_at,data`);
  if (!inv) notFound();
  const { seller, buyer } = inv.data, t = invoiceLines(inv.data), tax = t.registered;
  return (
    <div className="wrap page">
      <Print />
      <article className="invoice">
        <header><Image src="/brand/logo.webp" alt="" width={765} height={870} /><div><h1>{tax ? "Tax invoice" : "Invoice"}</h1><p>Number {inv.number}<br />Date {new Date(inv.issued_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}<br />Order {o.order_number}</p></div></header>
        <div className="inv-who"><section><h2>Sold by</h2><p>{seller.name}<br />{seller.address && lines(seller.address)}{seller.state}{tax && <><br />GSTIN {seller.gstin}</>}</p></section><section><h2>Sold to</h2><p>{buyer.name}<br />{lines(buyer.address)}{tax && buyer.state && `Place of supply: ${buyer.state}`}</p></section></div>
        <div className="inv-scroll" tabIndex={0} role="group" aria-label="What was bought"><table>
          <thead><tr><th scope="col">Piece</th>{tax && <th scope="col">HSN</th>}<th scope="col">Qty</th>{tax && <><th scope="col">Before tax</th><th scope="col">GST</th>{t.local ? <><th scope="col">CGST</th><th scope="col">SGST</th></> : <th scope="col">IGST</th>}</>}<th scope="col">Amount</th></tr></thead>
          <tbody>{t.lines.map((l, i) => <tr key={i}><th scope="row">{l.name}</th>{tax && <td>{l.hsn}</td>}<td>{l.quantity}</td>{tax && <><td>{money(l.taxable)}</td><td>{l.rate / 100}%</td>{t.local ? <><td>{money(l.cgst)}</td><td>{money(l.sgst)}</td></> : <td>{money(l.igst)}</td>}</>}<td>{money(l.total)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th>{tax && <td />}<td />{tax && <><td>{money(t.taxable)}</td><td />{t.local ? <><td>{money(t.cgst)}</td><td>{money(t.sgst)}</td></> : <td>{money(t.igst)}</td>}</>}<td>{money(t.total)}</td></tr></tfoot>
        </table></div>
        <p>{tax ? "Amounts include GST. Tax is not payable on reverse charge. " : ""}This invoice was made by computer and needs no signature.</p>
      </article>
    </div>
  );
}
