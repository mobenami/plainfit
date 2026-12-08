// Sign-in, sign-out and account deletion for the account route (auth spec
// AC3-AC11, AC20-AC24). Route loaders and actions call these; screens never
// touch supabase-js.

import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { getActiveSessions, getSyncState } from '../data/syncRepository'
import { AuthFailure, authErrorKind, isNetworkError, returnError } from './authErrors'
import { createEphemeralClient, getClient, storedSessionUser } from './client'
import { clearSignInRequest, noteSignInRequest, wasRequested } from './signInRequest'
import { engine } from './startSync'

export type AuthState = { status: 'guest' } | { status: 'signed-in'; userId: string; email: string }

/** Read from localStorage only: no network and no supabase-js for a guest (AC11, AC29). */
export function getAuthState(): AuthState {
  const user = storedSessionUser()
  return user ? { status: 'signed-in', userId: user.id, email: user.email } : { status: 'guest' }
}

/** Notes, in this tab, that the user left for Google, so a failure on return shows the Google message. */
const GOOGLE_NOTE = 'plainfit-signin-google'

const redirectTo = () => `${window.location.origin}/account`

const requireOnline = () => {
  if (!navigator.onLine) throw new AuthFailure('offline')
}

async function call<T>(step: Parameters<typeof authErrorKind>[1], work: () => Promise<T>): Promise<T> {
  requireOnline()
  try {
    return await work()
  } catch (error) {
    if (error instanceof AuthFailure) throw error
    throw new AuthFailure(authErrorKind(error, step), { cause: error })
  }
}

/**
 * First sync after sign-in (AC12-AC15). Any failure (the download, or saving
 * it on the device) becomes the AC27 message with "Try again": the user is
 * signed in and local data is as it was.
 */
async function afterSignIn(userId: string): Promise<void> {
  try {
    await engine.syncAfterSignIn(userId)
  } catch (error) {
    throw new AuthFailure('download-failed', { cause: error })
  }
}

/** Whether this device's data is linked to the signed-in account (false after a failed first download). */
export async function isAccountLinked(): Promise<boolean> {
  const state = getAuthState()
  return state.status === 'signed-in' && (await getSyncState()).userId === state.userId
}

/** AC4: the Google sign-in URL to leave for. */
export async function startGoogleSignIn(): Promise<string> {
  return call('google', async () => {
    const client = await getClient()
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo(), skipBrowserRedirect: true },
    })
    if (error) throw error
    sessionStorage.setItem(GOOGLE_NOTE, '1')
    return data.url
  })
}

/** Email link spec AC1, AC2: one email with a sign-in link and no code. */
export async function sendEmailSignIn(email: string): Promise<void> {
  await call('send', async () => {
    const client = await getClient()
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo(), shouldCreateUser: true },
    })
    if (error) throw error
    // Starting the email flow ends any Google attempt this tab noted.
    sessionStorage.removeItem(GOOGLE_NOTE)
    // Email link spec AC15: a link for this address now signs in without asking.
    noteSignInRequest(email, new Date())
  })
}

/** A verified email link whose session isn't on the device yet. */
interface VerifiedLink {
  client: SupabaseClient
  session: Session
  userId: string
  email: string
}

/**
 * Email link spec AC15-AC17: a link this browser didn't ask for, waiting for
 * "Sign in". Memory only: a reload or a closed page drops it, and the device
 * stays a guest.
 */
let pendingLink: VerifiedLink | null = null

export type RedirectOutcome = 'signed-in' | 'cancelled' | { confirm: string } | null

/** The address of the link waiting for confirmation, if any (AC15). */
export function pendingLinkEmail(): string | null {
  return pendingLink?.email ?? null
}

/**
 * Auth spec AC4 and email link spec AC3-AC7, AC14: handles Google's or the
 * email link's return to /account. Returns 'signed-in', 'cancelled', or null
 * when the URL carries no sign-in. Throws AuthFailure with the message to show.
 */
export async function completeRedirect(url: URL): Promise<RedirectOutcome> {
  const google = sessionStorage.getItem(GOOGLE_NOTE) !== null
  const failed = returnError(url, google)
  const tokenHash = url.searchParams.get('type') === 'email' ? url.searchParams.get('token_hash') : null
  const code = url.searchParams.get('code')
  if (failed || code || tokenHash) sessionStorage.removeItem(GOOGLE_NOTE)
  if (failed === 'cancelled') return 'cancelled'
  if (failed) throw new AuthFailure(failed)
  if (tokenHash) {
    pendingLink = null
    const link = await verifyEmailLink(tokenHash)
    if (!wasRequested(link.email, new Date())) {
      pendingLink = link
      return { confirm: link.email }
    }
    await adoptLink(link)
    return 'signed-in'
  }
  if (!code) return null
  const authCode = code
  const userId = await call(google ? 'google' : 'exchange', async () => {
    const client = await getClient()
    const { data, error } = await client.auth.exchangeCodeForSession(authCode)
    if (error) throw error
    return data.user.id
  })
  await afterSignIn(userId)
  return 'signed-in'
}

/**
 * Email link spec AC3, AC4: the link's token hash needs no code verifier, so
 * it works in whichever browser opens it. It is verified on an in-memory
 * client, so nothing is stored until the session is adopted (AC15-AC17).
 * Expired, used or damaged links all map to the expired-link message (AC7, AC14).
 */
async function verifyEmailLink(tokenHash: string): Promise<VerifiedLink> {
  return call('exchange', async () => {
    const client = await createEphemeralClient()
    const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
    if (error) throw error
    if (!data.user || !data.session) throw new Error('Sign-in returned no session')
    return { client, session: data.session, userId: data.user.id, email: data.user.email ?? '' }
  })
}

/** Stores the link's session on the device, then runs the first sync (AC3, AC15). */
async function adoptLink(link: VerifiedLink): Promise<void> {
  await call('exchange', async () => {
    const client = await getClient()
    const { error } = await client.auth.setSession({
      access_token: link.session.access_token,
      refresh_token: link.session.refresh_token,
    })
    if (error) throw error
  })
  pendingLink = null
  clearSignInRequest()
  await afterSignIn(link.userId)
}

/**
 * AC15 "Sign in". Offline keeps the link waiting so the user can try again
 * (AC18); with nothing waiting (a reload dropped it) the link is spent.
 */
export async function confirmPendingLink(): Promise<void> {
  const link = pendingLink
  if (!link) throw new AuthFailure('link-expired')
  try {
    await adoptLink(link)
  } catch (error) {
    if (!(error instanceof AuthFailure && error.kind === 'offline')) pendingLink = null
    throw error
  }
}

/**
 * AC16 "Cancel": drops the waiting link and revokes its session on the
 * server. The device was never signed in, so there is nothing to clear here.
 */
export async function cancelPendingLink(): Promise<'revoked' | 'dropped'> {
  const link = pendingLink
  pendingLink = null
  if (!link || !navigator.onLine) return 'dropped'
  const { error } = await link.client.auth.signOut({ scope: 'local' })
  // A failed revoke (offline or a server error) is not shown: the session's
  // tokens existed only in the memory just dropped, so no one can use it, and
  // "Cancel" must leave the user on the guest view with no message (AC16).
  return error ? 'dropped' : 'revoked'
}

/** AC27 "Try again": repeats the first sync for the signed-in user. */
export async function retryDownload(): Promise<void> {
  const state = getAuthState()
  if (state.status !== 'signed-in') throw new AuthFailure('download-failed')
  requireOnline()
  await afterSignIn(state.userId)
}

/** AC9: a workout in progress blocks sign-in. */
export async function hasWorkoutInProgress(): Promise<boolean> {
  return (await getActiveSessions()).length > 0
}

/** AC21 "Try again". */
export async function syncNow(): Promise<void> {
  await engine.sync()
}

/** AC22: works offline; removes the account's data from this device. */
export async function signOut(): Promise<void> {
  clearSignInRequest()
  await engine.signOutAndClear()
}

/** AC24: deletes the account on the server, then signs out. */
export async function deleteAccount(): Promise<void> {
  if (!navigator.onLine) throw new AuthFailure('delete-offline')
  try {
    await engine.deleteAccount()
  } catch (error) {
    throw new AuthFailure(isNetworkError(error) ? 'delete-offline' : 'delete-failed', { cause: error })
  }
}
