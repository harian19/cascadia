/** Supabase settings baked into this build. Both are public values; never a secret key. */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

/** True when this build was given a Supabase project to talk to. */
export const onlineAvailable = Boolean(SUPABASE_URL && SUPABASE_KEY);
