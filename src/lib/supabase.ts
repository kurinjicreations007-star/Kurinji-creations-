/** The shop's Supabase project. Both values are public by design: the database decides who may change what. */
export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://yyhqadkojmnnttnnoqxz.supabase.co").replace(/\/$/, "");
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable__FJiPgRZFS4fWVQKmY5hnA_v3RnoaN1";
export const photoBucket = "shop-pieces";
