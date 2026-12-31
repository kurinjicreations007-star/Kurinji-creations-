/** The shop's Supabase project. Both values are public by design: the database decides who may change what. */
export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://jubopzqecnbmjtfzngph.supabase.co").replace(/\/$/, "");
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_QpfgY6vbFZVcuQkbRoToYw_EdmgvO9j";
export const photoBucket = "shop-pieces";
