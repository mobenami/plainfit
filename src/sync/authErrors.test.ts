import { describe, expect, it } from 'vitest'
import { authErrorKind, returnError } from './authErrors'
import { NetworkError } from './remote'

const named = (name: string, fields: Record<string, unknown> = {}) => Object.assign(new Error('x'), { name, ...fields })

describe('authErrorKind (AC4-AC8, AC28)', () => {
  it.each([
    ['a failed fetch, any step', new TypeError('Failed to fetch'), 'send', 'offline'],
    ['a retryable auth fetch error', named('AuthRetryableFetchError'), 'verify', 'offline'],
    ['our network error', new NetworkError(), 'google', 'offline'],
    ['email rate limit by code', named('AuthApiError', { code: 'over_email_send_rate_limit', status: 429 }), 'send', 'too-many'],
    ['email rate limit by status', named('AuthApiError', { status: 429 }), 'send', 'too-many'],
    ['other send failure', named('AuthApiError', { code: 'unexpected_failure', status: 500 }), 'send', 'send-failed'],
    ['wrong or expired code', named('AuthApiError', { code: 'otp_expired', status: 403 }), 'verify', 'code-failed'],
    ['link from another browser', named('AuthPKCECodeVerifierMissingError'), 'exchange', 'link-other-device'],
    ['used link', named('AuthApiError', { code: 'flow_state_not_found', status: 404 }), 'exchange', 'link-expired'],
    ['Google start failure', new Error('boom'), 'google', 'google-failed'],
    ['unknown error, send', new Error('boom'), 'send', 'send-failed'],
  ] as const)('%s → %s', (_name, error, step, expected) => {
    expect(authErrorKind(error, step)).toBe(expected)
  })
})

describe('returnError (AC4, AC7)', () => {
  const url = (s: string) => new URL(`http://localhost/account${s}`)
  it.each([
    ['no error', '?code=abc', true, null],
    ['Google cancelled', '?error=access_denied&error_description=x', true, 'cancelled'],
    ['Google failed', '?error=server_error', true, 'google-failed'],
    ['expired link (query)', '?error=access_denied&error_code=otp_expired', false, 'link-expired'],
    ['expired link (hash), new tab with no note', '#error=access_denied&error_code=otp_expired', false, 'link-expired'],
    ['plain page', '', false, null],
  ])('%s', (_name, search, google, expected) => {
    expect(returnError(url(search), google)).toBe(expected)
  })
})
