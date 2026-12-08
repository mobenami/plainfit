// The Supabase client, loaded on first use with a dynamic import: a guest who
// never signs in never downloads supabase-js or sends a request (AC29).

import type { SupabaseClient } from '@supabase/supabase-js'

/** Where supabase-js keeps the session in localStorage (fixed, so it can be checked without loading the client). */
export const AUTH_STORAGE_KEY = 'plainfit-auth'

let clientPromise: Promise<SupabaseClient> | null = null
let onSignedOut: (() => void) | null = null

/** Called when supabase-js signs out by itself (a refresh that failed for good). */
export function setSupabaseSignedOutHandler(handler: () => void): void {
  onSignedOut = handler
}

function config(): { url: string; key: string } {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not set')
  return { url, key }
}

export function getClient(): Promise<SupabaseClient> {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const { url, key } = config()
    const client = createClient(url, key, {
      auth: {
        flowType: 'pkce',
        storageKey: AUTH_STORAGE_KEY,
        // /account exchanges the code itself, so it can block mid-workout (AC9) and map errors.
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
      },
      // The sync engine retries on its own triggers (online, foreground, a
      // change, "Try again"). postgrest's retries only delay a failure, e.g.
      // ~7 s per offline pull, which sign-out then waits on (AC22).
      db: { retry: false },
    })
    client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') onSignedOut?.()
    })
    return client
  })
  return clientPromise
}

/**
 * A client that keeps its session in memory only (email link spec AC15-AC17).
 * It verifies an email link without storing anything on the device, so a link
 * this browser didn't ask for signs nothing in until the user confirms. It has
 * no sign-out handler: its sign-out never clears the device.
 */
export async function createEphemeralClient(): Promise<SupabaseClient> {
  const { createClient } = await import('@supabase/supabase-js')
  const { url, key } = config()
  return createClient(url, key, {
    auth: {
      flowType: 'pkce',
      storageKey: 'plainfit-auth-link',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    db: { retry: false },
  })
}

/** The stored session's user, read from localStorage only (works offline, loads nothing). */
export function storedSessionUser(): { id: string; email: string } | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || !('user' in parsed)) return null
    const user: unknown = parsed.user
    if (typeof user !== 'object' || user === null || !('id' in user) || typeof user.id !== 'string') return null
    const email = 'email' in user && typeof user.email === 'string' ? user.email : ''
    return { id: user.id, email }
  } catch (error) {
    // A corrupt entry is no session: the user signs in again.
    if (error instanceof SyntaxError) return null
    throw error
  }
}
