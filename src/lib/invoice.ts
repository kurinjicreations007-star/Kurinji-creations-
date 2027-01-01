export type InvoiceData = {
  seller: { name: string; address: string; state: string; gstin: string }; buyer: { name: string; address: string; state: string | null }; delivery_paise: number; cod_fee_paise: number;
  lines: { name: string; variant: string | null; hsn: string | null; gst_bps: number; quantity: number; net_paise: number }[];
};
export type InvoiceLine = { name: string; hsn: string; quantity: number | null; rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };

/** Prices include GST, so the tax is taken out of what was paid. Within the seller's state it is split into two equal halves.
 *  Delivery and the cash fee follow the highest rate among the pieces. A seller without a GSTIN may not show tax. */
export function invoiceLines(d: InvoiceData) {
  const registered = !!d.seller.gstin, local = !d.buyer.state || d.buyer.state === d.seller.state, top = Math.max(0, ...d.lines.map((l) => l.gst_bps));
  const line = (name: string, hsn: string, quantity: number | null, total: number, bps: number): InvoiceLine => {
    const rate = registered ? bps : 0, tax = total - (total * 10000) / (10000 + rate), half = local ? Math.round(tax / 2) : 0, igst = local ? 0 : Math.round(tax);
    return { name, hsn, quantity, rate, taxable: total - 2 * half - igst, cgst: half, sgst: half, igst, total };
  };
  const lines = d.lines.map((l) => line(l.variant ? `${l.name}, ${l.variant}` : l.name, l.hsn ?? "", l.quantity, l.net_paise, l.gst_bps));
  if (d.delivery_paise) lines.push(line("Delivery", "", null, d.delivery_paise, top));
  if (d.cod_fee_paise) lines.push(line("Cash on delivery fee", "", null, d.cod_fee_paise, top));
  const sum = (k: "taxable" | "cgst" | "sgst" | "igst" | "total") => lines.reduce((n, l) => n + l[k], 0);
  return { registered, local, lines, taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), total: sum("total") };
}
export const gstinOk = (v: string) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v);
