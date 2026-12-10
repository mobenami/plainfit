import { describe, expect, it } from 'vitest'
import { formatsFor } from './formats'

const en = formatsFor('en')
const he = formatsFor('he')
const dec = (day: number, hour = 10) => new Date(2026, 11, day, hour)

describe('unit (Hebrew language support spec AC12)', () => {
  it.each([
    ['reps', false, 'reps', 'חזרות'],
    ['reps', true, 'reps each side', 'חזרות לכל צד'],
    ['seconds', false, 's', 'שנ׳'],
    ['seconds', true, 's each side', 'שנ׳ לכל צד'],
  ] as const)('%s per side %s → %s / %s', (measure, perSide, english, hebrew) => {
    expect(en.unit(measure, perSide)).toBe(english)
    expect(he.unit(measure, perSide)).toBe(hebrew)
  })
})

describe('workoutDate (history spec AC9; Hebrew language support spec AC13)', () => {
  it.each([
    { date: dec(1), now: dec(3), english: 'Dec 1', hebrew: '1 בדצמ׳' },
    { date: new Date(2025, 11, 30, 10), now: new Date(2026, 0, 2, 10), english: 'Dec 30, 2025', hebrew: '30 בדצמ׳ 2025' },
    { date: dec(1, 23), now: dec(1, 23), english: 'Dec 1', hebrew: '1 בדצמ׳' },
    { date: new Date(2026, 0, 2, 0, 5), now: dec(3), english: 'Jan 2', hebrew: '2 בינו׳' },
  ])('$english / $hebrew', ({ date, now, english, hebrew }) => {
    expect(en.workoutDate(date, now)).toBe(english)
    expect(he.workoutDate(date, now)).toBe(hebrew)
  })
})

describe('dayCode and workoutLabel (AC9)', () => {
  it('keeps A and B in English and shows Hebrew letters in Hebrew', () => {
    expect(en.dayCode('A')).toBe('A')
    expect(he.dayCode('A')).toBe('א׳')
    expect(he.dayCode('B')).toBe('ב׳')
  })

  it.each([
    ['A', 'Push, legs and hips', 'Workout A: Push, legs and hips'],
    ['B', 'Shoulders, legs and core', 'Workout B: Shoulders, legs and core'],
  ])('%s + %s → %s', (code, name, label) => {
    expect(en.workoutLabel(code, name)).toBe(label)
  })

  it('labels Hebrew days with the Hebrew letter', () => {
    expect(he.workoutLabel('A', 'דחיקה, רגליים ואגן')).toBe('אימון א׳: דחיקה, רגליים ואגן')
    expect(he.workoutLabel('B', 'כתפיים, רגליים וליבה')).toBe('אימון ב׳: כתפיים, רגליים וליבה')
  })
})

describe('testList (exercise types spec AC24; Hebrew language support spec AC9)', () => {
  it.each([
    [['push-ups', 'squats', 'plank'], 'push-ups, squats in 60 seconds and a plank hold', 'שכיבות סמיכה, סקוואטים ב־60 שניות והחזקת פלאנק'],
    [['plank', 'push-ups'], 'push-ups and a plank hold', 'שכיבות סמיכה והחזקת פלאנק'],
    [['squats'], 'squats in 60 seconds', 'סקוואטים ב־60 שניות'],
    [[], '', ''],
  ] as const)('%o', (steps, english, hebrew) => {
    expect(en.testList(steps)).toBe(english)
    expect(he.testList(steps)).toBe(hebrew)
  })
})
