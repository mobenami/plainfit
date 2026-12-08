import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { completeRedirect } from './auth'
import { AuthFailure } from './authErrors'

const fake = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  syncAfterSignIn: vi.fn(),
}))

vi.mock('./client', () => ({
  getClient: () =>
    Promise.resolve({ auth: { verifyOtp: fake.verifyOtp, exchangeCodeForSession: fake.exchangeCodeForSession } }),
  storedSessionUser: () => null,
}))
vi.mock('./startSync', () => ({ engine: { syncAfterSignIn: fake.syncAfterSignIn } }))

const GOOGLE_NOTE = 'plainfit-signin-google'
const url = (search: string) => new URL(`http://localhost/account${search}`)
const apiError = (code: string, status: number) => Object.assign(new Error(code), { name: 'AuthApiError', code, status })

async function failureKind(promise: Promise<unknown>) {
  const caught: unknown = await promise.then(
    () => null,
    (error: unknown) => error,
  )
  expect(caught).toBeInstanceOf(AuthFailure)
  return caught instanceof AuthFailure ? caught.kind : null
}

beforeEach(() => {
  fake.verifyOtp.mockResolvedValue({ data: { user: { id: 'u1' }, session: {} }, error: null })
  fake.exchangeCodeForSession.mockResolvedValue({ data: { user: { id: 'u2' } }, error: null })
  fake.syncAfterSignIn.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('completeRedirect: email link (email link spec AC3-AC7, AC9, AC14)', () => {
  it('verifies the token hash, runs the first sync for that user and signs in', async () => {
    sessionStorage.setItem(GOOGLE_NOTE, '1')
    await expect(completeRedirect(url('?token_hash=pkce_h&type=email'))).resolves.toBe('signed-in')
    expect(fake.verifyOtp).toHaveBeenCalledWith({ token_hash: 'pkce_h', type: 'email' })
    expect(fake.syncAfterSignIn).toHaveBeenCalledWith('u1')
    expect(fake.exchangeCodeForSession).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(GOOGLE_NOTE)).toBeNull()
  })

  it.each([
    ['expired or used (otp_expired)', { data: { user: null, session: null }, error: apiError('otp_expired', 403) }],
    ['a success with no user', { data: { user: null, session: null }, error: null }],
  ])('%s → the expired-link message, no sync', async (_name, answer) => {
    fake.verifyOtp.mockResolvedValue(answer)
    expect(await failureKind(completeRedirect(url('?token_hash=pkce_h&type=email')))).toBe('link-expired')
    expect(fake.syncAfterSignIn).not.toHaveBeenCalled()
  })

  it('a request that never reached the server → offline', async () => {
    fake.verifyOtp.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await failureKind(completeRedirect(url('?token_hash=pkce_h&type=email')))).toBe('offline')
  })

  it('offline → offline message without calling the server', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(await failureKind(completeRedirect(url('?token_hash=pkce_h&type=email')))).toBe('offline')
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

  it('a failed first sync → download-failed', async () => {
    fake.syncAfterSignIn.mockRejectedValue(new Error('pull failed'))
    expect(await failureKind(completeRedirect(url('?token_hash=pkce_h&type=email')))).toBe('download-failed')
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
