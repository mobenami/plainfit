// /account: sign in with Google or email, see the account, sign out, delete it
// (auth spec AC3-AC9, AC20-AC24, AC27). Loaders and actions call src/sync;
// the screen renders strings only.

import { redirect, redirectDocument, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import {
  completeRedirect,
  deleteAccount,
  getAuthState,
  hasWorkoutInProgress,
  isAccountLinked,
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
}

export const ACCOUNT_INTENTS = {
  google: 'google',
  sendEmail: 'send-email',
  changeEmail: 'change-email',
  retryDownload: 'retry-download',
  syncNow: 'sync-now',
  signOut: 'sign-out',
  deleteAccount: 'delete-account',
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

export async function accountLoader({ request }: LoaderFunctionArgs): Promise<AccountData | Response> {
  const url = new URL(request.url)
  const inProgress = await hasWorkoutInProgress()
  let error: AuthErrorKind | null = null
  const before = getAuthState()
  // A return from Google or an email link is finished here, for a guest with
  // no workout in progress (AC9). A signed-in user's link is ignored: it
  // would replace this account's data without the sign-out warning (AC23).
  if (before.status === 'guest' && !inProgress) {
    try {
      const outcome = await completeRedirect(url)
      if (outcome === 'signed-in') return redirect('/')
    } catch (caught) {
      error = failureKind(caught)
    }
  }
  const auth = getAuthState()
  // Signed in but the first download never finished (AC27, also after a reload).
  if (auth.status === 'signed-in' && !error && !(await isAccountLinked())) error = 'download-failed'
  return { auth, inProgress, error }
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
