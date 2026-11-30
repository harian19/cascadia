/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  /** The project's publishable key (sb_publishable_…). Public; never a secret key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
