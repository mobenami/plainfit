import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelPendingLink,
  completeRedirect,
  confirmPendingLink,
  pendingLinkEmail,
  sendEmailSignIn,
  signOut,
} from './auth'
import { AuthFailure } from './authErrors'
import { noteSignInRequest, wasRequested } from './signInRequest'

const fake = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  linkSignOut: vi.fn(),
  setSession: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signInWithOtp: vi.fn(),
  syncAfterSignIn: vi.fn(),
  signOutAndClear: vi.fn(),
}))

vi.mock('./client', () => ({
  getClient: () =>
    Promise.resolve({
      auth: {
        setSession: fake.setSession,
        exchangeCodeForSession: fake.exchangeCodeForSession,
        signInWithOtp: fake.signInWithOtp,
      },
    }),
  createEphemeralClient: () => Promise.resolve({ auth: { verifyOtp: fake.verifyOtp, signOut: fake.linkSignOut } }),
  storedSessionUser: () => null,
}))
vi.mock('./startSync', () => ({
  engine: { syncAfterSignIn: fake.syncAfterSignIn, signOutAndClear: fake.signOutAndClear },
}))

const GOOGLE_NOTE = 'plainfit-signin-google'
const LINK = '?token_hash=pkce_h&type=email'
const SESSION = { access_token: 'at', refresh_token: 'rt' }
const url = (search: string) => new URL(`http://localhost/account${search}`)
const apiError = (code: string, status: number) => Object.assign(new Error(code), { name: 'AuthApiError', code, status })
const verified = (email = 'a@example.test') => ({ data: { user: { id: 'u1', email }, session: SESSION }, error: null })

async function failureKind(promise: Promise<unknown>) {
  const caught: unknown = await promise.then(
    () => null,
    (error: unknown) => error,
  )
  expect(caught).toBeInstanceOf(AuthFailure)
  return caught instanceof AuthFailure ? caught.kind : null
}

beforeEach(() => {
  fake.verifyOtp.mockResolvedValue(verified())
  fake.linkSignOut.mockResolvedValue({ error: null })
  fake.setSession.mockResolvedValue({ data: {}, error: null })
  fake.exchangeCodeForSession.mockResolvedValue({ data: { user: { id: 'u2' } }, error: null })
  fake.signInWithOtp.mockResolvedValue({ error: null })
  fake.syncAfterSignIn.mockResolvedValue(undefined)
  fake.signOutAndClear.mockResolvedValue(undefined)
})

afterEach(async () => {
  await cancelPendingLink()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.clear()
})

describe('sending (email link spec AC15)', () => {
  it('notes the address this browser asked for', async () => {
    await sendEmailSignIn('a@example.test')
    expect(wasRequested('a@example.test', new Date())).toBe(true)
  })

  it('a failed send notes nothing', async () => {
    fake.signInWithOtp.mockResolvedValue({ error: apiError('unexpected_failure', 500) })
    expect(await failureKind(sendEmailSignIn('a@example.test'))).toBe('send-failed')
    expect(wasRequested('a@example.test', new Date())).toBe(false)
  })
})

describe('completeRedirect: a link this browser asked for (AC3)', () => {
  beforeEach(() => noteSignInRequest('a@example.test', new Date()))

  it('verifies the token hash, stores the session, runs the first sync and signs in', async () => {
    sessionStorage.setItem(GOOGLE_NOTE, '1')
    await expect(completeRedirect(url(LINK))).resolves.toBe('signed-in')
    expect(fake.verifyOtp).toHaveBeenCalledWith({ token_hash: 'pkce_h', type: 'email' })
    expect(fake.setSession).toHaveBeenCalledWith(SESSION)
    expect(fake.syncAfterSignIn).toHaveBeenCalledWith('u1')
    expect(fake.exchangeCodeForSession).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(GOOGLE_NOTE)).toBeNull()
    expect(wasRequested('a@example.test', new Date())).toBe(false)
    expect(pendingLinkEmail()).toBeNull()
  })

  it('a failed first sync → download-failed', async () => {
    fake.syncAfterSignIn.mockRejectedValue(new Error('pull failed'))
    expect(await failureKind(completeRedirect(url(LINK)))).toBe('download-failed')
  })
})

describe('completeRedirect: a link this browser did not ask for (AC4, AC15-AC18)', () => {
  it.each([
    ['no request at all', null],
    ['a request for another address', 'b@example.test'],
  ])('%s → asks to confirm, storing and syncing nothing', async (_name, requested) => {
    if (requested) noteSignInRequest(requested, new Date())
    await expect(completeRedirect(url(LINK))).resolves.toEqual({ confirm: 'a@example.test' })
    expect(pendingLinkEmail()).toBe('a@example.test')
    expect(fake.setSession).not.toHaveBeenCalled()
    expect(fake.syncAfterSignIn).not.toHaveBeenCalled()
  })

  it('"Sign in" stores the session and runs the first sync', async () => {
    await completeRedirect(url(LINK))
    await confirmPendingLink()
    expect(fake.setSession).toHaveBeenCalledWith(SESSION)
    expect(fake.syncAfterSignIn).toHaveBeenCalledWith('u1')
    expect(pendingLinkEmail()).toBeNull()
  })

  it('"Sign in" offline keeps the link waiting, then works once online (AC18)', async () => {
    await completeRedirect(url(LINK))
    vi.stubGlobal('navigator', { onLine: false })
    expect(await failureKind(confirmPendingLink())).toBe('offline')
    expect(pendingLinkEmail()).toBe('a@example.test')
    vi.unstubAllGlobals()
    await confirmPendingLink()
    expect(fake.syncAfterSignIn).toHaveBeenCalledWith('u1')
  })

  it('"Sign in" with a refused session drops the link → link-expired', async () => {
    await completeRedirect(url(LINK))
    fake.setSession.mockResolvedValue({ data: {}, error: apiError('session_expired', 403) })
    expect(await failureKind(confirmPendingLink())).toBe('link-expired')
    expect(pendingLinkEmail()).toBeNull()
  })

  it('"Sign in" with a failed first sync → download-failed (AC18)', async () => {
    await completeRedirect(url(LINK))
    fake.syncAfterSignIn.mockRejectedValue(new Error('pull failed'))
    expect(await failureKind(confirmPendingLink())).toBe('download-failed')
    expect(pendingLinkEmail()).toBeNull()
  })

  it('"Sign in" with nothing waiting (dropped by a reload) → link-expired (AC17)', async () => {
    expect(await failureKind(confirmPendingLink())).toBe('link-expired')
  })

  it('"Cancel" revokes the session and drops the link; "Sign in" then fails (AC16)', async () => {
    await completeRedirect(url(LINK))
    await expect(cancelPendingLink()).resolves.toBe('revoked')
    expect(fake.linkSignOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(pendingLinkEmail()).toBeNull()
    expect(fake.setSession).not.toHaveBeenCalled()
    expect(await failureKind(confirmPendingLink())).toBe('link-expired')
  })

  it.each([
    ['offline', false, { error: null }],
    ['a failed revoke', true, { error: apiError('unexpected_failure', 500) }],
  ])('"Cancel" with %s still drops the link without an error', async (_name, online, answer) => {
    await completeRedirect(url(LINK))
    fake.linkSignOut.mockResolvedValue(answer)
    vi.stubGlobal('navigator', { onLine: online })
    await expect(cancelPendingLink()).resolves.toBe('dropped')
    expect(pendingLinkEmail()).toBeNull()
  })

  it('a newer link replaces the waiting one', async () => {
    await completeRedirect(url(LINK))
    fake.verifyOtp.mockResolvedValue(verified('c@example.test'))
    await completeRedirect(url('?token_hash=pkce_2&type=email'))
    expect(pendingLinkEmail()).toBe('c@example.test')
  })
})

describe('completeRedirect: failures and non-links (AC7, AC9, AC14)', () => {
  it.each([
    ['expired or used (otp_expired)', { data: { user: null, session: null }, error: apiError('otp_expired', 403) }],
    ['a success with no session', { data: { user: { id: 'u1' }, session: null }, error: null }],
  ])('%s → the expired-link message, nothing stored', async (_name, answer) => {
    fake.verifyOtp.mockResolvedValue(answer)
    expect(await failureKind(completeRedirect(url(LINK)))).toBe('link-expired')
    expect(fake.setSession).not.toHaveBeenCalled()
    expect(pendingLinkEmail()).toBeNull()
  })

  it('a request that never reached the server → offline', async () => {
    fake.verifyOtp.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await failureKind(completeRedirect(url(LINK)))).toBe('offline')
  })

  it('offline → offline message without calling the server', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(await failureKind(completeRedirect(url(LINK)))).toBe('offline')
    expect(fake.verifyOtp).not.toHaveBeenCalled()
  })

  it.each(['?token_hash=pkce_h', '?token_hash=pkce_h&type=recovery', '?type=email', ''])(
    '%j carries no email sign-in → null, no call',
    async (search) => {
      await expect(completeRedirect(url(search))).resolves.toBeNull()
      expect(fake.verifyOtp).not.toHaveBeenCalled()
    },
  )

  it('an error on the URL → the expired-link message', async () => {
    expect(await failureKind(completeRedirect(url('?error=access_denied&error_code=otp_expired')))).toBe('link-expired')
    expect(fake.verifyOtp).not.toHaveBeenCalled()
  })
})

describe('completeRedirect: Google return (auth spec AC4, unchanged)', () => {
  it('exchanges the code and signs in', async () => {
    sessionStorage.setItem(GOOGLE_NOTE, '1')
    await expect(completeRedirect(url('?code=c'))).resolves.toBe('signed-in')
    expect(fake.exchangeCodeForSession).toHaveBeenCalledWith('c')
    expect(fake.syncAfterSignIn).toHaveBeenCalledWith('u2')
    expect(fake.verifyOtp).not.toHaveBeenCalled()
  })

  it('an old ?code= email link from another browser → the expired-link message', async () => {
    fake.exchangeCodeForSession.mockRejectedValue(Object.assign(new Error('x'), { name: 'AuthPKCECodeVerifierMissingError' }))
    expect(await failureKind(completeRedirect(url('?code=c')))).toBe('link-expired')
  })
})

describe('signOut', () => {
  it('forgets the address this browser asked for', async () => {
    noteSignInRequest('a@example.test', new Date())
    await signOut()
    expect(wasRequested('a@example.test', new Date())).toBe(false)
    expect(fake.signOutAndClear).toHaveBeenCalled()
  })
})
