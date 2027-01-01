import { expect, test } from "@playwright/test";
import type { Piece } from "../src/data/shop";
import { find, goesWith, parse, toAddress } from "../src/lib/filter";
import { gstinOk, invoiceLines } from "../src/lib/invoice";
import { distance, search } from "../src/lib/search";

const make = (name: string, type: string, more: Partial<Piece> = {}): Piece => ({ id: name, slug: name.toLowerCase().replaceAll(" ", "-"), name, summary: "", details: [], type: { slug: type.toLowerCase(), name: type, order: 1 }, price: 1000, stock: 5, low: 3, images: [{ src: "/x", alt: "" }], variants: [], sizeLabel: "Size", audience: "everyone", occasions: [], tags: [], facts: [], ratings: 0, popularity: 0, sold: 0, created: "2026-01-01", sample: false, ...more });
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
