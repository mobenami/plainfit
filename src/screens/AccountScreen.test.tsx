import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthFailure } from '../sync/authErrors'
import { setSyncStatus } from '../sync/syncStatus'
import { renderRoute, seedProgram } from '../test/renderRoute'
import { setDisplayedLanguage } from '../i18n/languageStore'

const auth = vi.hoisted(() => ({
  getAuthState: vi.fn(),
  hasWorkoutInProgress: vi.fn(),
  isAccountLinked: vi.fn(),
  completeRedirect: vi.fn(),
  startGoogleSignIn: vi.fn(),
  sendEmailSignIn: vi.fn(),
  pendingLinkEmail: vi.fn(),
  confirmPendingLink: vi.fn(),
  cancelPendingLink: vi.fn(),
  retryDownload: vi.fn(),
  syncNow: vi.fn(),
  signOut: vi.fn(),
  deleteAccount: vi.fn(),
}))
vi.mock('../sync/auth', () => auth)

/**
 * A paragraph by its whole text: the email sits in its own <bdi> (Hebrew
 * language support spec AC20), so the text spans two elements.
 */
const paragraph = (text: string) => (_: string, element: Element | null) =>
  element?.tagName === 'P' && element.textContent === text

const GUEST = { status: 'guest' } as const
const SIGNED_IN = { status: 'signed-in', userId: 'u1', email: 'a@example.test' } as const

beforeEach(() => {
  auth.getAuthState.mockReturnValue(GUEST)
  auth.hasWorkoutInProgress.mockResolvedValue(false)
  auth.isAccountLinked.mockResolvedValue(true)
  auth.completeRedirect.mockResolvedValue(null)
  auth.sendEmailSignIn.mockResolvedValue(undefined)
  auth.pendingLinkEmail.mockReturnValue(null)
  auth.confirmPendingLink.mockResolvedValue(undefined)
  auth.cancelPendingLink.mockImplementation(() => {
    auth.pendingLinkEmail.mockReturnValue(null)
    return Promise.resolve('revoked')
  })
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

  it('sends one email and shows the check-email step with no code; resend and a different email (link AC1, AC6, AC12)', async () => {
    const { user } = renderRoute('/account')
    await sendEmail(user, ' a@example.test ')
    expect(await screen.findByText(paragraph('We sent a sign-in link to a@example.test.'))).toBeInTheDocument()
    expect(screen.getByText('Open the link to sign in. It works once, for 1 hour.')).toBeInTheDocument()
    expect(screen.queryByLabelText('6-digit code')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
    expect(auth.sendEmailSignIn).toHaveBeenCalledWith('a@example.test')

    await user.click(screen.getByRole('button', { name: 'Send again' }))
    await waitFor(() => expect(auth.sendEmailSignIn).toHaveBeenCalledTimes(2))
    expect(await screen.findByText(paragraph('We sent a sign-in link to a@example.test.'))).toBeInTheDocument()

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

  it.each([
    ['send-failed', "Couldn't send the email. Try again."],
    ['too-many', 'Too many emails. Wait a few minutes and try again.'],
    ['offline', "You're offline. Connect to the internet to sign in."],
  ] as const)('a failed resend (%s) stays on the check-email step (link AC8, AC9)', async (kind, text) => {
    const { user } = renderRoute('/account')
    await sendEmail(user, 'a@example.test')
    auth.sendEmailSignIn.mockRejectedValue(new AuthFailure(kind))
    await user.click(await screen.findByRole('button', { name: 'Send again' }))
    expect(await alert()).toHaveTextContent(text)
    expect(screen.getByText(paragraph('We sent a sign-in link to a@example.test.'))).toBeInTheDocument()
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

  it('an email link return opens home (link AC3)', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 15, plankSec: 25 })
    auth.completeRedirect.mockResolvedValue('signed-in')
    const { router } = renderRoute('/account?token_hash=pkce_abc&type=email')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(auth.completeRedirect).toHaveBeenCalledWith(expect.objectContaining({ search: '?token_hash=pkce_abc&type=email' }))
  })

  it('after a failed link the address is clean, and a new email shows no old alert (link AC19)', async () => {
    auth.completeRedirect.mockRejectedValue(new AuthFailure('link-expired'))
    const { user, router } = renderRoute('/account?token_hash=pkce_old&type=email')
    expect(await alert()).toHaveTextContent('This sign-in link has expired or was already used. Send a new email.')
    expect(router.state.location.search).toBe('')
    await sendEmail(user, 'a@example.test')
    expect(await screen.findByText(paragraph('We sent a sign-in link to a@example.test.'))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(auth.completeRedirect).toHaveBeenCalledTimes(1)
  })

  it('a good return opens home', async () => {
    auth.completeRedirect.mockResolvedValue('signed-in')
    const { router } = renderRoute('/account?code=abc')
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/account'))
  })
})

describe('a link this browser did not ask for (link AC4, AC15-AC18)', () => {
  const askToConfirm = () => {
    auth.completeRedirect.mockImplementation(() => {
      auth.pendingLinkEmail.mockReturnValue('a@example.test')
      return Promise.resolve({ confirm: 'a@example.test' })
    })
  }
  const dialog = () => screen.findByRole('dialog', { name: 'Sign in as a@example.test?' })

  it('asks first, with Cancel focused; no data → no workouts line', async () => {
    askToConfirm()
    const { router } = renderRoute('/account?token_hash=pkce_abc&type=email')
    const box = await dialog()
    expect(within(box).getByText("This sign-in link wasn't requested on this device. Continue only if you asked for it.")).toBeInTheDocument()
    expect(within(box).queryByText('Your workouts on this device will be added to this account.')).not.toBeInTheDocument()
    expect(within(box).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(router.state.location.search).toBe('')
    expect(auth.confirmPendingLink).not.toHaveBeenCalled()
  })

  it('with local data, says the workouts will be added', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 15, plankSec: 25 })
    askToConfirm()
    renderRoute('/account?token_hash=pkce_abc&type=email')
    expect(within(await dialog()).getByText('Your workouts on this device will be added to this account.')).toBeInTheDocument()
  })

  it('"Sign in" signs in and opens home', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 15, plankSec: 25 })
    askToConfirm()
    const { user, router } = renderRoute('/account?token_hash=pkce_abc&type=email')
    await user.click(within(await dialog()).getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(auth.confirmPendingLink).toHaveBeenCalledTimes(1)
  })

  it('"Cancel" leaves a guest on the form with no message (AC16)', async () => {
    askToConfirm()
    const { user } = renderRoute('/account?token_hash=pkce_abc&type=email')
    await user.click(within(await dialog()).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(auth.cancelPendingLink).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Email me a sign-in link' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('offline on "Sign in": the alert shows in the dialog, which stays open (AC18)', async () => {
    askToConfirm()
    auth.confirmPendingLink.mockRejectedValue(new AuthFailure('offline'))
    const { user } = renderRoute('/account?token_hash=pkce_abc&type=email')
    const box = await dialog()
    await user.click(within(box).getByRole('button', { name: 'Sign in' }))
    expect(await within(box).findByRole('alert')).toHaveTextContent("You're offline. Connect to the internet to sign in.")
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('a link that was dropped meanwhile: the dialog closes and the expired message shows', async () => {
    askToConfirm()
    auth.confirmPendingLink.mockImplementation(() => {
      auth.pendingLinkEmail.mockReturnValue(null)
      return Promise.reject(new AuthFailure('link-expired'))
    })
    const { user } = renderRoute('/account?token_hash=pkce_abc&type=email')
    await user.click(within(await dialog()).getByRole('button', { name: 'Sign in' }))
    expect(await alert()).toHaveTextContent('This sign-in link has expired or was already used. Send a new email.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('workout in progress (AC9)', () => {
  it.each(['?code=abc', '?token_hash=pkce_abc&type=email'])('blocks sign-in and offers to resume; a link (%s) does not sign in', async (search) => {
    auth.hasWorkoutInProgress.mockResolvedValue(true)
    renderRoute(`/account${search}`)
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
    expect(await screen.findByText(paragraph('Signed in as a@example.test'))).toBeInTheDocument()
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

  it.each(['?code=abc', '?token_hash=pkce_abc&type=email'])('ignores a sign-in link (%s) while already signed in (no silent account switch)', async (search) => {
    renderRoute(`/account${search}`)
    expect(await screen.findByText(paragraph('Signed in as a@example.test'))).toBeInTheDocument()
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

describe('AccountScreen in Hebrew (Hebrew language support spec AC9, AC16, AC20)', () => {
  it('shows the guest view in Hebrew', async () => {
    setDisplayedLanguage('he')
    auth.getAuthState.mockReturnValue(GUEST)
    renderRoute('/account')
    expect(await screen.findByRole('heading', { level: 1, name: 'חשבון' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'המשך עם Google' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'אימייל' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'שלח לי קישור התחברות' })).toBeInTheDocument()
  })

  it('wraps the email in <bdi> inside the Hebrew signed-in line', async () => {
    setDisplayedLanguage('he')
    auth.getAuthState.mockReturnValue(SIGNED_IN)
    renderRoute('/account')
    const line = await screen.findByText(paragraph('מחובר בתור a@example.test'))
    expect(line.querySelector('bdi')).toHaveTextContent('a@example.test')
    expect(screen.getByRole('button', { name: 'התנתק' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'מחק חשבון' })).toBeInTheDocument()
  })
})
