// Maps sign-in failures to the fixed messages of the account screen (auth spec
// AC4-AC8, AC24, AC27, AC28). No raw error ever reaches the UI.

import { NetworkError } from './remote'

// Checked by name and fields, not with supabase-js helpers, so this module
// doesn't pull supabase-js into the main bundle (guests never load it, AC29).
const named = (error: unknown, name: string) => error instanceof Error && error.name === name

function apiError(error: unknown): { code?: string; status?: number } | null {
  if (!(error instanceof Error) || error.name !== 'AuthApiError') return null
  // Safe: only reads two optional fields, and each is type-checked below.
  const { code, status } = error as Error & { code?: unknown; status?: unknown }
  return {
    ...(typeof code === 'string' ? { code } : {}),
    ...(typeof status === 'number' ? { status } : {}),
  }
}

export type AuthErrorKind =
  | 'invalid-email'
  | 'send-failed'
  | 'too-many'
  | 'code-failed'
  | 'link-expired'
  | 'link-other-device'
  | 'google-failed'
  | 'offline'
  | 'download-failed'
  | 'delete-offline'
  | 'delete-failed'

/** A sign-in step failed; `kind` picks the message. */
export class AuthFailure extends Error {
  readonly kind: AuthErrorKind

  constructor(kind: AuthErrorKind, options?: { cause?: unknown }) {
    super(`Sign-in failed: ${kind}`, options)
    this.name = 'AuthFailure'
    this.kind = kind
  }
}

export type AuthStep = 'send' | 'verify' | 'exchange' | 'google'

const GENERIC: Record<AuthStep, AuthErrorKind> = {
  send: 'send-failed',
  verify: 'code-failed',
  exchange: 'link-expired',
  google: 'google-failed',
}

/**
 * The server confirmed the account or session no longer exists: no stored
 * session, or "user not found" / "session not found" (a deleted account's
 * token gets a 403 from /user). A rate limit, a 500 or anything else is not
 * proof, so it never wipes the device (AC24).
 */
export function isAuthGone(error: unknown): boolean {
  if (named(error, 'AuthSessionMissingError')) return true
  const api = apiError(error)
  if (!api) return false
  return api.code === 'user_not_found' || api.code === 'session_not_found' || api.code === 'refresh_token_not_found'
}

/**
 * The request never reached the server. supabase-js also throws
 * AuthRetryableFetchError for a 500-530 answer, with that status; only status
 * 0 (or none) means the fetch itself failed. A server error is not "offline"
 * (AC5, AC21).
 */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof NetworkError || error instanceof TypeError) return true
  if (!named(error, 'AuthRetryableFetchError')) return false
  // Safe: only reads one optional field, type-checked here.
  const { status } = error as Error & { status?: unknown }
  return typeof status !== 'number' || status === 0
}

/** The message for an error thrown by a sign-in step. */
export function authErrorKind(error: unknown, step: AuthStep): AuthErrorKind {
  if (isNetworkError(error)) return 'offline'
  if (step === 'exchange' && named(error, 'AuthPKCECodeVerifierMissingError')) return 'link-other-device'
  const api = apiError(error)
  if (step === 'send' && api && (api.code === 'over_email_send_rate_limit' || api.status === 429)) return 'too-many'
  return GENERIC[step]
}

/**
 * The error Supabase put on the URL it sent back to `/account`, if any.
 * Parameters can be in the query or the hash. `google` is whether this tab
 * noted a Google sign-in before leaving; an email link opened from a mail app
 * lands in a new tab with no note, so the email messages apply.
 */
export function returnError(url: URL, google: boolean): AuthErrorKind | 'cancelled' | null {
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const param = (name: string) => url.searchParams.get(name) ?? hash.get(name)
  const error = param('error')
  const code = param('error_code')
  if (!error && !code) return null
  if (google) return error === 'access_denied' ? 'cancelled' : 'google-failed'
  return 'link-expired'
}
