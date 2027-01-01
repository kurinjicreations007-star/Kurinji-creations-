import { expect, test } from "@playwright/test";
import type { Piece } from "../src/data/shop";
import { parseCsv, readCatalogue, toCsv, type CsvRow } from "../src/lib/catalogue-csv";
import { feed } from "../src/lib/feed";
import { emailBody, emailWords, templates, type Message } from "../src/lib/message-text";
import { find, goesWith, parse, toAddress } from "../src/lib/filter";
import { gstinOk, invoiceLines } from "../src/lib/invoice";
import { distance, search } from "../src/lib/search";

const make = (name: string, type: string, more: Partial<Piece> = {}): Piece => ({ id: name, slug: name.toLowerCase().replaceAll(" ", "-"), name, summary: "", details: [], type: { slug: type.toLowerCase(), name: type, order: 1 }, price: 1000, stock: 5, low: 3, images: [{ src: "/x", alt: "" }], variants: [], sizeLabel: "Size", audience: "everyone", occasions: [], tags: [], facts: [], ratings: 0, popularity: 0, sold: 0, created: "2026-01-01", sample: false, returnDays: 7, ...more });
const all = [
  make("Lotus pendant", "Necklaces", { occasions: ["Gift"], colour: "Blue", price: 2490 }), make("Lotus infinity necklace", "Necklaces", { price: 2890 }), make("Lotus jhumkas", "Earrings", { occasions: ["Wedding"], price: 1890 }), make("Petal drops", "Earrings"), make("Lotus studs", "Earrings"),
  make("Blue halo ring", "Rings", { colour: "Blue", occasions: ["Wedding"], variants: [{ id: "a", size: "8", price: 1990, stock: 2 }, { id: "b", size: "10", price: 2100, stock: 0 }] }), make("Twin strand ring", "Rings", { price: 990 }), make("Blue line band", "Rings", { stock: 0, price: 1690 }),
  make("Twin strand bangle", "Bangles and bracelets", { mrp: 2000 }), make("Infinity bracelet", "Bangles and bracelets"), make("Petal anklet", "Anklets"), make("Lotus hairpin", "Hair accessories"),
];
const names = (q: string) => search(all, q).map((p) => p.name);

test("one wrong, missing, extra or swapped letter anywhere still finds the piece in the first three", () => {
  let tried = 0;
  for (const p of all) for (let i = 0; i < p.name.length; i++) {
    if (p.name[i] === " ") continue;
    const cut = (mid: string, skip = 1) => p.name.slice(0, i) + mid + p.name.slice(i + skip);
    for (const typed of [cut("x"), cut("q"), cut(""), cut(`${p.name[i]}z`), ...(p.name[i + 1] && p.name[i + 1] !== " " ? [cut(p.name[i + 1] + p.name[i], 2)] : [])]) { tried++; expect(names(typed).slice(0, 3), typed).toContain(p.name); }
  }
  expect(tried).toBeGreaterThan(700);
});
test("search understands types, plurals, other languages and half-typed words", () => {
  for (const [q, first] of [["rings", "ring"], ["kolusu", "Petal anklet"], ["kolusi", "Petal anklet"], ["earings", "earrings"], ["neck", "necklace"], ["neckalce", "necklace"], ["LOTUS  pendant!", "Lotus pendant"], ["the ring for my wedding", "Blue halo ring"]] as const)
    expect(`${names(q)[0]} ${search(all, q)[0]?.type.name}`.toLowerCase(), q).toContain(first.toLowerCase());
  expect(names("lotus pendamt")[0]).toBe("Lotus pendant"); expect(names("jhumka")[0]).toBe("Lotus jhumkas"); expect(names("jimikki").length).toBe(3); expect(names("kada")).toContain("Twin strand bangle");
  for (const q of ["", "  ", "the", "laptop", "<script>", "%_'"]) expect(names(q), q).toEqual([]);
  expect(distance("ring", "rnig")).toBe(1); expect(distance("ring", "ringing")).toBe(3);
});
test("filters narrow the list, combine, and keep sold-out pieces last", () => {
  const list = (address: string) => find(all, parse(Object.fromEntries([...new URLSearchParams(address)].map(([k, , ], _, l) => [k, l.filter((x) => x[0] === k).map((x) => x[1])]))));
  expect(list("type=rings").items.map((p) => p.name)).toEqual(["Blue halo ring", "Twin strand ring", "Blue line band"]);
  expect(list("type=rings&sort=low").items.map((p) => p.name)).toEqual(["Twin strand ring", "Blue halo ring", "Blue line band"]);
  expect(list("type=rings&stock=1").items).toHaveLength(2); expect(list("offer=1").items.map((p) => p.name)).toEqual(["Twin strand bangle"]);
  expect(list("colour=Blue").items).toHaveLength(2); expect(list("colour=Blue&occasion=Wedding").items.map((p) => p.name)).toEqual(["Blue halo ring"]); expect(list("occasion=Wedding&occasion=Gift").items).toHaveLength(3);
  expect(list("min=2000&max=2500").items.map((p) => p.name)).toEqual(["Lotus pendant", "Blue halo ring"]); expect(list("size=8").items).toHaveLength(1); expect(list("size=10").items).toHaveLength(0);
  expect(list("q=lotus&type=earrings").items).toHaveLength(2);
});
test("the address is read safely and written back the same", () => {
  const f = parse({ q: " lotus ", type: "rings", colour: ["Blue", "Red"], min: "-5", max: "2500", rating: "9", sort: "constructor", page: "0", stock: "1" });
  expect(f).toMatchObject({ q: "lotus", colour: ["Blue", "Red"], min: undefined, max: 2500, rating: undefined, sort: "match", page: 1, stock: true });
  expect(toAddress(f)).toBe("/shop?q=lotus&type=rings&colour=Blue&colour=Red&max=2500&stock=1"); expect(toAddress(parse({}))).toBe("/shop");
});
test("suggested pieces are of other types and can be bought", () => {
  const list = goesWith(all[5], all); expect(list.map((p) => p.name)).toEqual(expect.arrayContaining(["Lotus jhumkas", "Lotus pendant"])); expect(list.every((p) => p.type.slug !== "rings" && p.stock > 0)).toBe(true);
});

test("invoice tax is taken out of the price, and every column adds up", () => {
  const data = { seller: { name: "K", address: "", state: "Tamil Nadu", gstin: "33ABCDE1234F1Z5" }, buyer: { name: "A", address: "", state: "Tamil Nadu" }, delivery_paise: 6000, cod_fee_paise: 0, lines: [{ name: "Chain", variant: null, hsn: "7117", gst_bps: 300, quantity: 1, net_paise: 90000 }, { name: "Clip", variant: "Red", hsn: null, gst_bps: 1800, quantity: 3, net_paise: 33333 }] };
  for (const state of ["Tamil Nadu", "Kerala"]) for (const gstin of ["", data.seller.gstin]) {
    const t = invoiceLines({ ...data, seller: { ...data.seller, gstin }, buyer: { ...data.buyer, state } });
    expect(t.total).toBe(129333); expect(t.taxable + t.cgst + t.sgst + t.igst).toBe(t.total); for (const l of t.lines) expect(l.taxable + l.cgst + l.sgst + l.igst).toBe(l.total);
    expect(t.cgst).toBe(t.sgst); if (!gstin) expect(t.taxable).toBe(t.total); else { expect(t.igst > 0).toBe(state === "Kerala"); expect(t.lines[2].rate).toBe(1800); }
  }
  expect(gstinOk("33ABCDE1234F1Z5")).toBe(true); expect(gstinOk("33ABCDE1234F1X5")).toBe(false);
});

const product: CsvRow = { id: "p1", slug: "lotus-ring", name: "Lotus ring", category_id: "c1", short_description: 'Blue, "bright"', description: "One\nTwo", price_paise: 149000, compare_at_price_paise: null, stock_quantity: 5, low_stock_threshold: 3, colour: null, material: "-925 silver", dimensions: null, weight_grams: 4, care_instructions: null, video_url: null, audience: "women", occasions: ["Gift", "Wedding"], tags: ["மோதிரம்"], size_label: "Size", gst_bps: 300, hsn_code: "7117", return_days: 7, seo_title: null, seo_description: null, is_sample: false,
  product_images: [{ image_url: "https://x.test/a.jpg", alt_text: "Ring" }], product_variants: [{ id: "v1", colour: null, size: "8", price_paise: null, stock_quantity: 2 }, { id: "v2", colour: null, size: "10", price_paise: 159000, stock_quantity: 3 }] };
const types = [{ id: "c1", name: "Rings" }];
test("a downloaded spreadsheet reads back without changing anything", () => {
  const csv = toCsv([product], types, () => true), { changes, errors } = readCatalogue(csv, [product], types, []); expect(errors).toEqual([]); expect(changes).toHaveLength(1);
  expect(csv).toContain("'-925 silver"); // a cell that looks like a formula is made harmless
  expect(changes[0]).toMatchObject({ id: "p1", shown: true, photos: [{ src: "https://x.test/a.jpg", alt: "Ring" }], product: { name: "Lotus ring", price_paise: 149000, description: "One\nTwo", short_description: 'Blue, "bright"', material: "-925 silver", tags: ["மோதிரம்"], occasions: ["Gift", "Wedding"], gst_bps: 300, compare_at_price_paise: null, variants: [{ id: "v1", stock: 2, was: 2, price_paise: null }, { id: "v2", stock: 3, was: 3, price_paise: 159000 }] } });
});
test("a small spreadsheet changes only its own columns, and keeps choices it leaves out", () => {
  const { changes, errors } = readCatalogue("Name;Size choice;Stock\r\nlotus ring;10;9\r\nlotus ring;12;4\r\n", [product], types, []); expect(errors).toEqual([]);
  expect(changes[0].product).toMatchObject({ material: "-925 silver", price_paise: 149000, variants: [{ id: "v1", stock: 2, was: 2 }, { id: "v2", stock: 9, was: 3 }, { size: "12", stock: 4, was: 0 }] }); expect(changes[0].shown).toBeUndefined();
});
test("mistakes in a spreadsheet are found with their line before anything is saved", () => {
  const read = (csv: string, files: string[] = []) => readCatalogue(csv, [product], types, files).errors.join(" ");
  expect(read("Name,Type,Price\nNew ring,Rings,abc")).toContain("Line 2: the price"); expect(read("Name,Type,Price\nNew ring,Hats,100")).toContain("no type called Hats"); expect(read("Link name,Name\ngone,Gone ring")).toContain("no product with the link name gone");
  expect(read("Name,Colr\nLotus ring,x")).toContain("not known: Colr"); expect(read("Name,Type,Price,Photos\nNew ring,Rings,100,a.jpg")).toContain("choose the photo a.jpg"); expect(read("Name,Type,Price,Photos\nNew ring,Rings,100,A.jpg", ["a.JPG"])).toBe("");
  expect(read("Name,Type,Price\nNew ring,Rings,100\nNew ring,Rings,100")).toContain("Each one needs a colour choice"); expect(read("Name,Stock\nLotus ring,9")).toContain("comes in choices"); expect(read("Name,Type,Price\nNew ring,Rings,10.50")).toContain("not a number");
  expect(parseCsv('a,"b ""c""\nd",e\n\n1,2,3')).toEqual([{ line: 1, cells: ["a", 'b "c"\nd', "e"] }, { line: 4, cells: ["1", "2", "3"] }]);
});

test("every message has words, WhatsApp texts match their values, and nothing typed by a customer becomes code", () => {
  const order = { id: "i", token: "t", number: 1001, name: "<img src=x> Devi", address: "1 <b>Road</b>\nChennai", total_paise: 105000, discount_paise: 5000, shipping_paise: 6000, cod_fee_paise: 4000, method: "cod", payment: "cod_due", items: [{ name: "Chain & co", choice: "Blue", quantity: 2, paise: 100000 }] };
  const message = (kind: string): Message => ({ id: "m", kind, channel: "email", to: "a@b.cd", data: { courier: "Blue Dart", tracking: "1", url: "https://t.example", amount_paise: 5000, piece: "Ring", note: "<i>", name: "Ring", slug: "ring", variant: null, choice: null }, order });
  for (const kind of ["placed", "sent", "delivered", "cancelled", "refunded", "return_approved", "return_declined", "unpaid", "shop_order", "shop_return", "back"]) {
    const w = emailWords(message(kind))!, { html, text } = emailBody(w, "Shop\n<u>"); expect(w.subject.length, kind).toBeGreaterThan(5); expect(text + w.subject).not.toMatch(/undefined|null|NaN/); expect(html).not.toMatch(/<(img|b|i|u)[ >]/);
  }
  for (const [kind, t] of Object.entries(templates)) { const places = t.text.match(/\{\{\d\}\}/g)!, values = t.values(message(kind), order); expect(values.length, kind).toBe(places.length); expect(new Set(places).size).toBe(values.length); expect(values.join()).not.toMatch(/undefined|null|NaN/); }
});

test("the product list has one entry for each choice, and the right prices", () => {
  const ring = make("Ring & co", "Rings", { id: "r", mrp: 2500, variants: [{ id: "a", size: "8", price: 1990, stock: 2 }, { id: "b", size: "10", price: 2600, stock: 0 }] }), xml = feed([ring, make("Sample", "Rings", { sample: true })], { delivery: 60, freeAbove: 2000, zones: false }), [a, b, none] = xml.split("<item>").slice(1);
  expect(none).toBeUndefined(); for (const s of ["<g:id>a<", "<g:item_group_id>r<", "Ring &#38; co, 8", "<g:price>2500.00 INR<", "<g:sale_price>1990.00 INR<", "in_stock", "<g:price>60.00 INR<", "?choice=a<"]) expect(a).toContain(s);
  for (const s of ["<g:price>2600.00 INR<", "out_of_stock", "<g:price>0.00 INR<"]) expect(b).toContain(s); expect(b).not.toContain("sale_price"); expect(feed([ring], { delivery: 0, freeAbove: null, zones: true })).not.toContain("g:shipping");
});
