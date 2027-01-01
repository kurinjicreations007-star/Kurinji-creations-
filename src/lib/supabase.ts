/** The shop's Supabase project. Both values are public by design: the database decides who may change what. */
export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://kmwgbpqmigdxkomnjkry.supabase.co").replace(/\/$/, "");
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_YLhXcGf-tveL4UJNDq8Khw_y7OSyCwP";
export const photoBucket = "shop-pieces";
