/** The shop's Supabase project. Both values are public by design: the database decides who may change what. */
// Its own names, so that settings left in Vercel from an earlier database cannot send the shop to the wrong one.
export const supabaseUrl = (process.env.NEXT_PUBLIC_SHOP_DB_URL || "https://kmwgbpqmigdxkomnjkry.supabase.co").replace(/\/$/, "");
export const supabaseKey = process.env.NEXT_PUBLIC_SHOP_DB_KEY || "sb_publishable_YLhXcGf-tveL4UJNDq8Khw_y7OSyCwP";
export const photoBucket = "shop-pieces";
