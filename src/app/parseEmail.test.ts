import { describe, expect, it } from 'vitest'
import { parseEmail } from './parseEmail'

describe('parseEmail (auth spec AC5)', () => {
  it.each([
    ['', null],
    ['abc', null],
    ['a@', null],
    ['a@b', null],
    ['a b@example.test', null],
    ['a@example.test', 'a@example.test'],
    ['  a@example.test  ', 'a@example.test'],
  ])('%j → %j', (value, expected) => {
    expect(parseEmail(value)).toBe(expected)
  })
})
