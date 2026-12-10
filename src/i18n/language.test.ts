import { describe, expect, it } from 'vitest'
import { defaultLanguage, directionOf, isLanguage } from './language'

describe('defaultLanguage (Hebrew language support spec AC1, AC2)', () => {
  it.each([
    [['he'], 'he'],
    [['he-IL', 'en'], 'he'],
    [['HE-il'], 'he'],
    [['iw'], 'he'],
    [['iw-IL'], 'he'],
    [['en-US', 'he'], 'en'],
    [['fr'], 'en'],
    [['ar'], 'en'],
    [['hr'], 'en'],
    [[], 'en'],
  ] as const)('%o → %s', (preferred, language) => {
    expect(defaultLanguage(preferred)).toBe(language)
  })
})

describe('directionOf (AC17)', () => {
  it('is rtl for Hebrew and ltr for English', () => {
    expect(directionOf('he')).toBe('rtl')
    expect(directionOf('en')).toBe('ltr')
  })
})

describe('isLanguage', () => {
  it.each([
    ['en', true],
    ['he', true],
    ['fr', false],
    [null, false],
    [undefined, false],
  ])('%s → %s', (value, expected) => {
    expect(isLanguage(value)).toBe(expected)
  })
})
