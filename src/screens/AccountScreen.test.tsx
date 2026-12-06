import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthFailure } from '../sync/authErrors'
import { setSyncStatus } from '../sync/syncStatus'
import { renderRoute, seedProgram } from '../test/renderRoute'

const auth = vi.hoisted(() => ({
  getAuthState: vi.fn(),
  hasWorkoutInProgress: vi.fn(),
  isAccountLinked: vi.fn(),
  completeRedirect: vi.fn(),
  startGoogleSignIn: vi.fn(),
  sendEmailSignIn: vi.fn(),
  verifyEmailCode: vi.fn(),
  retryDownload: vi.fn(),
  syncNow: vi.fn(),
  signOut: vi.fn(),
  deleteAccount: vi.fn(),
}))
vi.mock('../sync/auth', () => auth)

const GUEST = { status: 'guest' } as const
const SIGNED_IN = { status: 'signed-in', userId: 'u1', email: 'a@example.test' } as const

beforeEach(() => {
  auth.getAuthState.mockReturnValue(GUEST)
  auth.hasWorkoutInProgress.mockResolvedValue(false)
  auth.isAccountLinked.mockResolvedValue(true)
  auth.completeRedirect.mockResolvedValue(null)
  auth.sendEmailSignIn.mockResolvedValue(undefined)
  auth.verifyEmailCode.mockResolvedValue(undefined)
  auth.signOut.mockResolvedValue(undefined)
  auth.deleteAccount.mockResolvedValue(undefined)
  auth.syncNow.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.clearAllMocks()
  setSyncStatus({ state: 'idle', pending: 0 })
})

const alert = () => screen.findByRole('alert')

async function sendEmail(user: ReturnType<typeof renderRoute>['user'], email: string) {
  const field = await screen.findByLabelText('Email')
  await user.clear(field)
  if (email) await user.type(field, email)
  await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
}

describe('guest view (AC3)', () => {
  it('offers Google and email, with or without a program', async () => {
    renderRoute('/account')
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/')
    expect(
      screen.getByText('Sign in to back up your workouts and use them on your other devices. PlainFit works without an account.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Email me a sign-in link' })).toBeInTheDocument()
  })
})

describe('email sign-in (AC5, AC6, AC8)', () => {
  it.each(['', 'abc', 'a@'])('rejects %j without sending, keeping the value', async (value) => {
    const { user } = renderRoute('/account')
    await sendEmail(user, value)
    expect(await alert()).toHaveTextContent('Enter a valid email address.')
    expect(auth.sendEmailSignIn).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Email')).toHaveValue(value)
  })

  it('sends one email and shows the code step; resend and a different email', async () => {
    const { user } = renderRoute('/account')
    await sendEmail(user, ' a@example.test ')
    expect(await screen.findByText('We sent a sign-in link and a 6-digit code to a@example.test.')).toBeInTheDocument()
    expect(screen.getByText('Open the link on this device, or enter the code here.')).toBeInTheDocument()
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument()
    expect(auth.sendEmailSignIn).toHaveBeenCalledWith('a@example.test')

    await user.click(screen.getByRole('button', { name: 'Send again' }))
    await waitFor(() => expect(auth.sendEmailSignIn).toHaveBeenCalledTimes(2))
    expect(await screen.findByLabelText('6-digit code')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Use a different email' }))
    expect(await screen.findByLabelText('Email')).toHaveValue('a@example.test')
  })

  it.each([
    ['send-failed', "Couldn't send the email. Try again."],
    ['too-many', 'Too many emails. Wait a few minutes and try again.'],
    ['offline', "You're offline. Connect to the internet to sign in."],
  ] as const)('shows %s and stays on the form', async (kind, text) => {
    auth.sendEmailSignIn.mockRejectedValue(new AuthFailure(kind))
    const { user } = renderRoute('/account')
    await sendEmail(user, 'a@example.test')
    expect(await alert()).toHaveTextContent(text)
    expect(screen.getByLabelText('Email')).toHaveValue('a@example.test')
  })

  it('a failed resend stays on the code step', async () => {
    const { user } = renderRoute('/account')
    await sendEmail(user, 'a@example.test')
    auth.sendEmailSignIn.mockRejectedValue(new AuthFailure('too-many'))
    await user.click(await screen.findByRole('button', { name: 'Send again' }))
    expect(await alert()).toHaveTextContent('Too many emails. Wait a few minutes and try again.')
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument()
  })

  it('the right code signs in and opens home', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 15, plankSec: 25 })
    const { user, router } = renderRoute('/account')
    await sendEmail(user, 'a@example.test')
    await user.type(await screen.findByLabelText('6-digit code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(auth.verifyEmailCode).toHaveBeenCalledWith('a@example.test', '123456')
  })

  it('a wrong code shows the message and keeps the code', async () => {
    auth.verifyEmailCode.mockRejectedValue(new AuthFailure('code-failed'))
    const { user } = renderRoute('/account')
    await sendEmail(user, 'a@example.test')
    await user.type(await screen.findByLabelText('6-digit code'), '000000')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await alert()).toHaveTextContent("That code didn't work. Check it, or send a new email.")
    expect(screen.getByLabelText('6-digit code')).toHaveValue('000000')
  })
})

describe('Google and link returns (AC4, AC7)', () => {
  it('Continue with Google starts the Google sign-in', async () => {
    auth.startGoogleSignIn.mockResolvedValue('https://accounts.example.test/o/oauth2')
    const { user } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    // The document navigation itself is left to E2E (jsdom doesn't navigate).
    await waitFor(() => expect(auth.startGoogleSignIn).toHaveBeenCalled())
  })

  it('offline: Continue with Google shows the offline message', async () => {
    auth.startGoogleSignIn.mockRejectedValue(new AuthFailure('offline'))
    const { user } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await alert()).toHaveTextContent("You're offline. Connect to the internet to sign in.")
  })

  it.each([
    ['google-failed', "Couldn't sign in with Google. Try again."],
    ['link-expired', 'This sign-in link has expired or was already used. Send a new email.'],
    ['link-other-device', 'Open the link on the device where you asked for it, or enter the code from the email there.'],
  ] as const)('a return with %s shows its message', async (kind, text) => {
    auth.completeRedirect.mockRejectedValue(new AuthFailure(kind))
    renderRoute('/account?code=abc')
    expect(await alert()).toHaveTextContent(text)
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
  })

  it('a cancelled Google sign-in shows no message', async () => {
    auth.completeRedirect.mockResolvedValue('cancelled')
    renderRoute('/account?error=access_denied')
    await screen.findByRole('heading', { name: 'Account' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('a good return opens home', async () => {
    auth.completeRedirect.mockResolvedValue('signed-in')
    const { router } = renderRoute('/account?code=abc')
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/account'))
  })
})

describe('workout in progress (AC9)', () => {
  it('blocks sign-in and offers to resume; a link does not sign in', async () => {
    auth.hasWorkoutInProgress.mockResolvedValue(true)
    renderRoute('/account?code=abc')
    expect(await screen.findByText('Finish or end your workout first. Then you can sign in.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume workout' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument()
    expect(auth.completeRedirect).not.toHaveBeenCalled()
  })
})

describe('signed in (AC20, AC21, AC27)', () => {
  beforeEach(() => auth.getAuthState.mockReturnValue(SIGNED_IN))

  it('shows the email, the status, Sign out and Delete account', async () => {
    renderRoute('/account')
    expect(await screen.findByText('Signed in as a@example.test')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('All changes are synced.')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument()
  })

  it.each([
    [{ state: 'syncing', pending: 0 }, 'Syncing…'],
    [{ state: 'idle', pending: 2 }, 'Syncing…'],
    [{ state: 'offline', pending: 1 }, "You're offline. Changes are saved on this device and sync when you're back online."],
    [{ state: 'failed', pending: 1 }, "Couldn't sync. Changes are saved on this device."],
  ] as const)('status %o', async (status, text) => {
    setSyncStatus(status)
    renderRoute('/account')
    expect(await screen.findByRole('status')).toHaveTextContent(text)
  })

  it('ignores a sign-in link while already signed in (no silent account switch)', async () => {
    renderRoute('/account?code=abc')
    expect(await screen.findByText('Signed in as a@example.test')).toBeInTheDocument()
    expect(auth.completeRedirect).not.toHaveBeenCalled()
  })

  it('signed in but never linked (after a reload): shows the download failure with "Try again"', async () => {
    auth.isAccountLinked.mockResolvedValue(false)
    renderRoute('/account')
    const box = await alert()
    expect(box).toHaveTextContent("Couldn't get your workouts from your account. Try again.")
    expect(within(box).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('"Try again" after a failed sync syncs now', async () => {
    setSyncStatus({ state: 'failed', pending: 1 })
    const { user } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(auth.syncNow).toHaveBeenCalled())
  })

  it('a failed download shows its message with "Try again", which retries', async () => {
    auth.isAccountLinked.mockResolvedValue(false)
    auth.retryDownload.mockResolvedValue(undefined)
    const { user, router } = renderRoute('/account')
    const box = await alert()
    expect(box).toHaveTextContent("Couldn't get your workouts from your account. Try again.")
    await user.click(within(box).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/account'))
    expect(auth.retryDownload).toHaveBeenCalled()
  })
})

describe('sign out and delete (AC22-AC24)', () => {
  beforeEach(() => auth.getAuthState.mockReturnValue(SIGNED_IN))

  it('Sign out confirms, focus on Cancel, then opens onboarding', async () => {
    const { user, router } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    expect(dialog).toHaveTextContent(
      "Your workouts stay in your account. This device's copy is removed. Sign in again to see them here.",
    )
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'))
    expect(auth.signOut).toHaveBeenCalled()
  })

  it('warns about unsynced changes', async () => {
    setSyncStatus({ state: 'offline', pending: 3 })
    const { user } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    expect(dialog).toHaveTextContent(
      "Some changes haven't synced yet. Signing out now loses them. Connect to the internet first to keep them.",
    )
    expect(within(dialog).getByRole('button', { name: 'Sign out anyway' })).toBeInTheDocument()
  })

  it('Delete account confirms, then opens onboarding', async () => {
    const { user, router } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete account?' })
    expect(dialog).toHaveTextContent(
      "This permanently deletes your account and all your workouts, on every device. This can't be undone.",
    )
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'))
  })

  it.each([
    ['delete-offline', "You're offline. Connect to the internet to delete your account."],
    ['delete-failed', "Couldn't delete your account. Try again."],
  ] as const)('%s shows in the dialog, which stays open', async (kind, text) => {
    auth.deleteAccount.mockRejectedValue(new AuthFailure(kind))
    const { user } = renderRoute('/account')
    await user.click(await screen.findByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete account?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
  })
})
