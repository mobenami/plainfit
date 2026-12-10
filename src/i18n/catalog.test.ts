import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { catalogFor } from './catalog'
import { heCatalog } from './catalog/he'

/** AC9 as amended: only the shape letters of Prone Y-T-W and the pike cue. */
const latinOutsideShapes = (text: string) => /[A-Za-z]/.test(text.replace(/\b[YTWV]\b/g, ''))

describe('the Hebrew catalog translations (Hebrew language support spec AC10)', () => {
  it('translate every exercise, program and day name, and nothing else', () => {
    expect(Object.keys(heCatalog.exercises).toSorted()).toEqual(catalog.exercises.map((e) => e.slug).toSorted())
    expect(Object.keys(heCatalog.programs).toSorted()).toEqual(catalog.programs.map((p) => p.slug).toSorted())
    expect(Object.keys(heCatalog.dayNames).toSorted()).toEqual([...new Set(catalog.programDays.map((d) => d.name))].toSorted())
  })

  it('contain no Latin letters except the shape letters Y, T, W and V (AC9)', () => {
    const texts = [
      ...Object.values(heCatalog.exercises).flatMap((e) => [e.name, e.cues]),
      ...Object.values(heCatalog.programs).flatMap((p) => [p.name, p.description]),
      ...Object.values(heCatalog.dayNames),
    ]
    expect(texts.filter(latinOutsideShapes)).toEqual([])
  })
})

describe('catalogFor (AC10, AC11)', () => {
  it('is the bundled catalog in English', () => {
    expect(catalogFor('en')).toBe(catalog)
  })

  it('gives Hebrew names, cues, descriptions and day names in Hebrew, built once', () => {
    const he = catalogFor('he')
    expect(he).toBe(catalogFor('he'))
    expect(he.exercises.find((e) => e.slug === 'wall_push_up')?.name).toBe('שכיבת סמיכה על הקיר')
    expect(he.exercises.find((e) => e.slug === 'push_up')?.name).toBe('שכיבת סמיכה')
    expect(he.exercises.find((e) => e.slug === 'bodyweight_squat')?.name).toBe('סקוואט במשקל גוף')
    expect(he.programs.find((p) => p.slug === 'beginner_3x')?.name).toBe('כל הגוף למתחילים')
    expect(he.programDays.find((d) => d.programSlug === 'beginner_3x' && d.dayCode === 'A')?.name).toBe('דחיקה, רגליים ואגן')
  })

  it('leaves every logic field untouched, so progression reads the same data', () => {
    const he = catalogFor('he')
    const strip = (rows: object[], keys: string[]) =>
      rows.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k))))
    expect(strip(he.exercises, ['name', 'cues'])).toEqual(strip(catalog.exercises, ['name', 'cues']))
    expect(strip(he.programs, ['name', 'description'])).toEqual(strip(catalog.programs, ['name', 'description']))
    expect(strip(he.programDays, ['name'])).toEqual(strip(catalog.programDays, ['name']))
    expect(he.programSlots).toBe(catalog.programSlots)
    expect(he.placementRules).toBe(catalog.placementRules)
  })
})
