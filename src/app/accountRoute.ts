// /account: sign in with Google or email, see the account, sign out, delete it
// (auth spec AC3-AC9, AC20-AC24, AC27). Loaders and actions call src/sync;
// the screen renders strings only.

import { redirect, redirectDocument, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { hasLocalData } from '../data/syncRepository'
import {
  cancelPendingLink,
  completeRedirect,
  confirmPendingLink,
  deleteAccount,
  getAuthState,
  hasWorkoutInProgress,
  isAccountLinked,
  pendingLinkEmail,
  retryDownload,
  sendEmailSignIn,
  signOut,
  startGoogleSignIn,
  syncNow,
  type AuthState,
} from '../sync/auth'
import { AuthFailure, type AuthErrorKind } from '../sync/authErrors'
import { parseEmail } from './parseEmail'

export interface AccountData {
  auth: AuthState
  /** AC9: a workout in progress blocks sign-in. */
  inProgress: boolean
  /** A failed return from Google or an email link (AC4, AC7), or a failed download (AC27). */
  error: AuthErrorKind | null
  /** Email link spec AC15: the address of a link this browser didn't ask for, waiting for "Sign in". */
  confirmEmail: string | null
  /** AC15: the device has workouts that signing in would add to the account. */
  localData: boolean
}

export const ACCOUNT_INTENTS = {
  google: 'google',
  sendEmail: 'send-email',
  changeEmail: 'change-email',
  retryDownload: 'retry-download',
  syncNow: 'sync-now',
  signOut: 'sign-out',
  deleteAccount: 'delete-account',
  confirmLink: 'confirm-link',
  cancelLink: 'cancel-link',
} as const

export interface AccountActionData {
  /** Which sign-in step to show: the email form or the check-email step (email link spec AC1). */
  step?: 'email' | 'sent'
  email?: string
  intent?: string
  error?: AuthErrorKind
}

const failureKind = (error: unknown): AuthErrorKind => {
  if (error instanceof AuthFailure) return error.kind
  throw error
}

const RETURN_PARAMS = ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description']

/** Whether the URL is a return from Google or an email link (query or hash). */
function isSignInReturn(url: URL): boolean {
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  return RETURN_PARAMS.some((name) => url.searchParams.has(name) || hash.has(name))
}

/**
 * Email link spec AC19: the failure from a return just handled, shown once on
 * the clean /account it redirects to. Memory only, so a reload drops it.
 */
let returnFailure: AuthErrorKind | null = null

export async function accountLoader({ request }: LoaderFunctionArgs): Promise<AccountData | Response> {
  const url = new URL(request.url)
  const inProgress = await hasWorkoutInProgress()
  const before = getAuthState()

  if (isSignInReturn(url)) {
    // A return from Google or an email link is finished here, for a guest with
    // no workout in progress (AC9). A signed-in user's link is ignored: it
    // would replace this account's data without the sign-out warning (AC23).
    returnFailure = null
    if (before.status === 'guest' && !inProgress) {
      try {
        if ((await completeRedirect(url)) === 'signed-in') return redirect('/')
      } catch (caught) {
        returnFailure = failureKind(caught)
      }
    }
    // A clean address, so revalidation and forms never handle the link again (AC19).
    return redirect('/account')
  }

  let error = returnFailure
  returnFailure = null
  const auth = getAuthState()
  // Signed in but the first download never finished (AC27, also after a reload).
  if (auth.status === 'signed-in' && !error && !(await isAccountLinked())) error = 'download-failed'
  const confirmEmail = auth.status === 'guest' && !inProgress ? pendingLinkEmail() : null
  const localData = confirmEmail !== null && (await hasLocalData())
  return { auth, inProgress, error, confirmEmail, localData }
}

export async function accountAction({ request }: ActionFunctionArgs): Promise<AccountActionData | Response | null> {
  const form = await request.formData()
  const intent = String(form.get('intent') ?? '')
  const typed = String(form.get('email') ?? '')

  switch (intent) {
    case ACCOUNT_INTENTS.google:
      try {
        return redirectDocument(await startGoogleSignIn())
      } catch (caught) {
        return { step: 'email', email: typed, intent, error: failureKind(caught) }
      }

    case ACCOUNT_INTENTS.sendEmail: {
      // From the check-email step this is "Send again": errors stay on that step (email link spec AC6, AC8).
      const from = form.get('step') === 'sent' ? 'sent' : 'email'
      const email = parseEmail(typed)
      if (!email) return { step: 'email', email: typed, intent, error: 'invalid-email' }
      try {
        await sendEmailSignIn(email)
      } catch (caught) {
        return { step: from, email, intent, error: failureKind(caught) }
      }
      return { step: 'sent', email, intent }
    }

    case ACCOUNT_INTENTS.changeEmail:
      return { step: 'email', email: typed, intent }

    case ACCOUNT_INTENTS.confirmLink:
      // A workout started in another tab meanwhile: the reloaded screen shows the block (AC9).
      if (await hasWorkoutInProgress()) return null
      try {
        await confirmPendingLink()
      } catch (caught) {
        return { intent, error: failureKind(caught) }
      }
      return redirect('/')

    case ACCOUNT_INTENTS.cancelLink:
      await cancelPendingLink()
      return null

    case ACCOUNT_INTENTS.retryDownload:
      try {
        await retryDownload()
      } catch (caught) {
        return { intent, error: failureKind(caught) }
      }
      return redirect('/')

    case ACCOUNT_INTENTS.syncNow:
      await syncNow()
      return null

    case ACCOUNT_INTENTS.signOut:
      await signOut()
      return redirect('/onboarding')

    case ACCOUNT_INTENTS.deleteAccount:
      try {
        await deleteAccount()
      } catch (caught) {
        return { intent, error: failureKind(caught) }
      }
      return redirect('/onboarding')

    default:
      throw new Error(`Unknown account intent: ${intent}`)
  }
}
