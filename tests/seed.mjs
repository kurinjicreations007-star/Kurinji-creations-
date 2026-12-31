// TESTS ONLY. Adds two accounts and a few made-up products to the local database. Refuses any other database.
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/127\.0\.0\.1:/.test(url)) throw new Error("Test data can only be added to a local database.");
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ok = async (p) => { const { data, error } = await p; if (error) throw new Error(JSON.stringify(error)); return data; };
const user = async (who) => (await ok(db.auth.admin.createUser({ email: `${who}@demo.test`, password: "demo-password-1", email_confirm: true }))).user.id;
const [owner, shopper] = [await user("owner"), await user("shopper")];
await ok(db.from("store_admins").insert({ user_id: owner }));
const cats = Object.fromEntries((await ok(db.from("product_categories").select("id,slug"))).map((c) => [c.slug, c.id]));
const pic = (n) => `/pieces/${n}-1.webp`;
const add = async (p, picture, variants = []) => {
  const { id } = await ok(db.from("products").insert({ is_active: true, position: 50, stock_quantity: 10, ...p }).select("id").single());
  await ok(db.from("product_images").insert({ product_id: id, image_url: pic(picture), alt_text: p.name, sort_order: 0, is_primary: true }));
  if (variants.length) await ok(db.from("product_variants").insert(variants.map((v, sort_order) => ({ product_id: id, sort_order, ...v }))));
  return id;
};
// Like the products from the earlier website: hidden, and with the same outside photo listed twice.
const older = await add({ slug: "test-older", name: "Test older ring", category_id: cats.rings, price_paise: 29900, is_active: false }, "blue-line-band");
await ok(db.from("product_images").delete().eq("product_id", older));
await ok(db.from("product_images").insert([0, 1].map((sort_order) => ({ product_id: older, image_url: "https://images.unsplash.com/photo-test?w=1200", sort_order }))));
// Colours and sizes with their own price and stock, and one choice that is sold out.
const cuff = await add({ slug: "test-cuff", name: "Test cuff", category_id: cats.bracelets, price_paise: 150000, compare_at_price_paise: 200000, size_label: "Cuff size", material: "Brass" }, "twin-strand-bangle",
  [{ colour: "Red", size: "S", stock_quantity: 2 }, { colour: "Red", size: "M", stock_quantity: 6, price_paise: 170000 }, { colour: "Green", size: "S", stock_quantity: 0 }, { colour: "Green", size: "M", stock_quantity: 5, price_paise: 180000 }]);
await add({ slug: "test-watch", name: "Test watch", category_id: cats.watches, price_paise: 499900, audience: "men", stock_quantity: 0 }, "blue-line-band");
await ok(db.from("product_questions").insert([{ product_id: cuff, user_id: shopper, question: "Does it open?", answer: "Yes, at the side." }, { product_id: cuff, user_id: shopper, question: "Not answered yet?" }]));
// A review needs a delivered order behind it.
const order = await ok(db.from("store_orders").insert({ customer_name: "Asha Test", phone: "9000000002", user_id: shopper, order_number: 900001, items: [{ name: "Test cuff" }], subtotal_paise: 150000 }).select("id").single());
const item = await ok(db.from("store_order_items").insert({ order_id: order.id, seller_id: (await ok(db.from("sellers").select("id").eq("is_house", true).single())).id, product_id: cuff, name: "Test cuff", unit_price_paise: 150000, quantity: 1, net_paise: 150000, commission_bps: 0 }).select("id").single());
await ok(db.from("product_reviews").insert({ product_id: cuff, user_id: shopper, item_id: item.id, author: "Asha", rating: 4, title: "Lovely weight", body: "Sits well on the wrist." }));
