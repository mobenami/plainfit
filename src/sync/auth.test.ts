import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAuthState } from './auth'
import { AUTH_STORAGE_KEY } from './client'

// If anything here loaded supabase-js, this would throw (AC29: guests never load it).
vi.mock('@supabase/supabase-js', () => {
  throw new Error('supabase-js must not load')
})

afterEach(() => localStorage.clear())

describe('getAuthState (AC11, AC26, AC29)', () => {
  it('is a guest with no stored session', () => {
    expect(getAuthState()).toEqual({ status: 'guest' })
  })

  it('reads the stored session offline, without loading supabase-js', () => {
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ access_token: 't', refresh_token: 'r', user: { id: 'u1', email: 'a@example.test' } }),
    )
    expect(getAuthState()).toEqual({ status: 'signed-in', userId: 'u1', email: 'a@example.test' })
  })

  it.each([
    ['corrupt JSON', '{not json'],
    ['no user', JSON.stringify({ access_token: 't' })],
    ['a user without an id', JSON.stringify({ user: { email: 'a@example.test' } })],
  ])('treats %s as no session', (_name, raw) => {
    localStorage.setItem(AUTH_STORAGE_KEY, raw)
    expect(getAuthState()).toEqual({ status: 'guest' })
  })
})
