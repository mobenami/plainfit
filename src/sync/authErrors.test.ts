import { describe, expect, it } from 'vitest'
import { authErrorKind, isAuthGone, isNetworkError, returnError } from './authErrors'
import { NetworkError } from './remote'

const named = (name: string, fields: Record<string, unknown> = {}) => Object.assign(new Error('x'), { name, ...fields })

describe('authErrorKind (AC4-AC8, AC28)', () => {
  it.each([
    ['a failed fetch, any step', new TypeError('Failed to fetch'), 'send', 'offline'],
    ['a retryable auth fetch error', named('AuthRetryableFetchError'), 'exchange', 'offline'],
    ['a fetch that never reached the server (status 0), send', named('AuthRetryableFetchError', { status: 0 }), 'send', 'offline'],
    ['status 0, Google', named('AuthRetryableFetchError', { status: 0 }), 'google', 'offline'],
    ['a server error (500) while online, send', named('AuthRetryableFetchError', { status: 500 }), 'send', 'send-failed'],
    ['a server error (500), Google', named('AuthRetryableFetchError', { status: 500 }), 'google', 'google-failed'],
    ['a server error (502), link', named('AuthRetryableFetchError', { status: 502 }), 'exchange', 'link-expired'],
    ['our network error', new NetworkError(), 'google', 'offline'],
    ['email rate limit by code', named('AuthApiError', { code: 'over_email_send_rate_limit', status: 429 }), 'send', 'too-many'],
    ['email rate limit by status', named('AuthApiError', { status: 429 }), 'send', 'too-many'],
    ['other send failure', named('AuthApiError', { code: 'unexpected_failure', status: 500 }), 'send', 'send-failed'],
    ['expired or used email link', named('AuthApiError', { code: 'otp_expired', status: 403 }), 'exchange', 'link-expired'],
    ['old ?code= link from another browser', named('AuthPKCECodeVerifierMissingError'), 'exchange', 'link-expired'],
    ['email link, status 0', named('AuthRetryableFetchError', { status: 0 }), 'exchange', 'offline'],
    ['damaged email link', new Error('Sign-in returned no user'), 'exchange', 'link-expired'],
    ['used link', named('AuthApiError', { code: 'flow_state_not_found', status: 404 }), 'exchange', 'link-expired'],
    ['Google start failure', new Error('boom'), 'google', 'google-failed'],
    ['unknown error, send', new Error('boom'), 'send', 'send-failed'],
  ] as const)('%s → %s', (_name, error, step, expected) => {
    expect(authErrorKind(error, step)).toBe(expected)
  })
})

describe('isNetworkError (AC5, AC21)', () => {
  it.each([
    ['a failed fetch', new TypeError('Failed to fetch'), true],
    ['our network error', new NetworkError(), true],
    ['retryable, status 0', named('AuthRetryableFetchError', { status: 0 }), true],
    ['retryable, no status', named('AuthRetryableFetchError'), true],
    ['retryable, status 500', named('AuthRetryableFetchError', { status: 500 }), false],
    ['retryable, status 530', named('AuthRetryableFetchError', { status: 530 }), false],
    ['an API error', named('AuthApiError', { status: 400 }), false],
  ] as const)('%s → %s', (_name, error, expected) => {
    expect(isNetworkError(error)).toBe(expected)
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

describe('isAuthGone (AC24: only a confirmed gone account wipes the device)', () => {
  it.each([
    ['no stored session', named('AuthSessionMissingError'), true],
    ['user not found (deleted account)', named('AuthApiError', { code: 'user_not_found', status: 403 }), true],
    ['session not found', named('AuthApiError', { code: 'session_not_found', status: 403 }), true],
    ['refresh token gone', named('AuthApiError', { code: 'refresh_token_not_found', status: 400 }), true],
    ['rate limit', named('AuthApiError', { code: 'over_request_rate_limit', status: 429 }), false],
    ['server error', named('AuthApiError', { code: 'unexpected_failure', status: 500 }), false],
    ['network', new TypeError('Failed to fetch'), false],
    ['anything else', new Error('boom'), false],
  ])('%s → %s', (_name, error, expected) => {
    expect(isAuthGone(error)).toBe(expected)
  })
})
