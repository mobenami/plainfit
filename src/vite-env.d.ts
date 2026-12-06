/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The Supabase project URL (auth and sync). Empty: sign-in fails with the generic message. */
  readonly VITE_SUPABASE_URL?: string
  /** The Supabase anon key. Never a service-role key. */
  readonly VITE_SUPABASE_ANON_KEY?: string
}
