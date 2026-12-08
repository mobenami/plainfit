import { afterEach, describe, expect, it } from 'vitest'
import { clearSignInRequest, noteSignInRequest, wasRequested } from './signInRequest'

const SENT = new Date('2026-12-08T09:00:00.000Z')
const at = (minutes: number) => new Date(SENT.getTime() + minutes * 60_000)

afterEach(() => localStorage.clear())

describe('wasRequested (email link spec AC15)', () => {
  it.each([
    ['same address, right away', 'a@example.test', 0, true],
    ['same address, 59 min later', 'a@example.test', 59, true],
    ['same address, 60 min later (link expired)', 'a@example.test', 60, false],
    ['same address, a day later', 'a@example.test', 24 * 60, false],
    ['same address in another case', 'A@Example.Test', 10, true],
    ['another address', 'b@example.test', 10, false],
    ['a clock that moved back before the request', 'a@example.test', -1, false],
  ])('%s → %s', (_name, linkEmail, minutes, expected) => {
    noteSignInRequest(' a@example.test ', SENT)
    expect(wasRequested(linkEmail, at(minutes))).toBe(expected)
  })

  it('no request → false', () => {
    expect(wasRequested('a@example.test', SENT)).toBe(false)
  })

  it.each([
    ['corrupt JSON', '{nope'],
    ['no email', JSON.stringify({ sentAt: SENT.getTime() })],
    ['no time', JSON.stringify({ email: 'a@example.test' })],
    ['not an object', '"a@example.test"'],
  ])('%s → false', (_name, raw) => {
    localStorage.setItem('plainfit-signin-request', raw)
    expect(wasRequested('a@example.test', SENT)).toBe(false)
  })

  it('a newer request for another address replaces the earlier one', () => {
    noteSignInRequest('a@example.test', SENT)
    noteSignInRequest('b@example.test', at(1))
    expect(wasRequested('a@example.test', at(2))).toBe(false)
    expect(wasRequested('b@example.test', at(2))).toBe(true)
  })

  it('cleared → false', () => {
    noteSignInRequest('a@example.test', SENT)
    clearSignInRequest()
    expect(wasRequested('a@example.test', SENT)).toBe(false)
  })
})
