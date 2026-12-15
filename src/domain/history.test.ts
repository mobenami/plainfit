import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import type { Exercise } from '../data/catalog/types'
import { catalogFor } from '../i18n/catalog'
import { formatsFor } from '../i18n/formats'
import {
  newVariantSlugs,
  progressSeries,
  streak,
  type HistorySession,
} from './history'
import { ALL_TYPES } from './exerciseTypes'
import { assignProgram } from './placement'
import { dayExercises } from './program'

// Local-time dates: weeks and dates follow the device's calendar day.
const dec = (day: number, hour = 10) => new Date(2026, 11, day, hour)
const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }

describe('streak (history spec AC1-AC3)', () => {
  const startedAt = dec(1, 9)

  it.each([
    { name: 'none', ended: [], now: 1, weeks: 0, thisWeek: 0 },
    { name: 'two in week 1', ended: [1, 3], now: 3, weeks: 0, thisWeek: 2 },
    { name: 'week 1 complete', ended: [1, 3, 5], now: 5, weeks: 1, thisWeek: 3 },
    { name: 'week 2 just started', ended: [1, 3, 5], now: 8, weeks: 1, thisWeek: 0 },
    { name: 'two complete weeks', ended: [1, 3, 5, 8, 10, 12], now: 12, weeks: 2, thisWeek: 3 },
    { name: 'week 2 ended short', ended: [1, 3, 5, 8, 10], now: 15, weeks: 0, thisWeek: 0 },
    { name: 'four in a week', ended: [1, 3, 5, 8, 10, 12, 13], now: 13, weeks: 2, thisWeek: 4 },
    { name: 'last day of week 1, incomplete', ended: [1, 3], now: 7, weeks: 0, thisWeek: 2 },
    { name: 'first day of week 2 after a complete week', ended: [1, 3, 7], now: 8, weeks: 1, thisWeek: 0 },
  ])('$name', ({ ended, now, weeks, thisWeek }) => {
    expect(
      streak({ startedAt, countedEndedAt: ended.map((d) => dec(d)), perWeek: 3, now: dec(now) }),
    ).toEqual({ weeks, thisWeek })
  })

  it('counts two workouts on the same day twice (AC3)', () => {
    const ended = [dec(1, 8), dec(1, 18), dec(3)]
    expect(streak({ startedAt, countedEndedAt: ended, perWeek: 3, now: dec(3) })).toEqual({
      weeks: 1,
      thisWeek: 3,
    })
  })

  it('ignores a workout ended before the program started', () => {
    const ended = [new Date(2026, 10, 30, 10), dec(1), dec(2)]
    expect(streak({ startedAt, countedEndedAt: ended, perWeek: 3, now: dec(2) })).toEqual({
      weeks: 0,
      thisWeek: 2,
    })
  })

  it('uses the program workouts per week', () => {
    expect(
      streak({ startedAt, countedEndedAt: [dec(1), dec(3)], perWeek: 2, now: dec(3) }),
    ).toEqual({ weeks: 1, thisWeek: 2 })
  })
})

describe('newVariantSlugs (history spec AC5-AC6)', () => {
  const startingLevels = assignProgram(P1, catalog).chainLevels
  const workoutB = (levels: { chain: string; level: number }[]): Exercise[] =>
    dayExercises('beginner_3x', levels, catalog, formatsFor('en'), ALL_TYPES, []).find((d) => d.dayCode === 'B')?.exercises ?? []

  it('tags nothing before the first level change', () => {
    const tagged = newVariantSlugs({
      exercises: workoutB(startingLevels),
      startingLevels,
      loggedSlugs: new Set(),
    })
    expect([...tagged]).toEqual([])
  })

  const pushUp = startingLevels.map((c) => (c.chain === 'push' ? { ...c, level: 4 } : c))
  const incline = startingLevels.map((c) => (c.chain === 'push' ? { ...c, level: 2 } : c))

  it('tags a variant after a level up until it is logged', () => {
    expect([
      ...newVariantSlugs({
        exercises: workoutB(pushUp),
        startingLevels,
        loggedSlugs: new Set(['knee_push_up']),
      }),
    ]).toEqual(['push_up'])
    expect([
      ...newVariantSlugs({
        exercises: workoutB(pushUp),
        startingLevels,
        loggedSlugs: new Set(['push_up']),
      }),
    ]).toEqual([])
  })

  it('treats a too-hard switch as a level change (AC6)', () => {
    // Ended before any Incline Push-up set was logged.
    expect([
      ...newVariantSlugs({
        exercises: workoutB(incline),
        startingLevels,
        loggedSlugs: new Set(['knee_push_up']),
      }),
    ]).toEqual(['incline_push_up'])
    // At least one Incline Push-up set logged.
    expect([
      ...newVariantSlugs({
        exercises: workoutB(incline),
        startingLevels,
        loggedSlugs: new Set(['knee_push_up', 'incline_push_up']),
      }),
    ]).toEqual([])
  })

  it('tags a chain with no starting level until it is logged', () => {
    const exercises = catalog.exercises.filter((e) => e.slug === 'pike_push_up')
    expect([...newVariantSlugs({ exercises, startingLevels, loggedSlugs: new Set() })]).toEqual([
      'pike_push_up',
    ])
  })
})

describe('progressSeries (history spec AC15-AC17)', () => {
  const set = (exerciseSlug: string, result: number, minute: number, day: number) => ({
    exerciseSlug,
    result,
    createdAt: new Date(2026, 11, day, 10, minute),
  })
  const session = (day: number, sets: HistorySession['sets']): HistorySession => ({
    endedAt: dec(day, 11),
    sets,
  })
  const series = (sessions: HistorySession[]) =>
    progressSeries({ sessions, programSlug: 'beginner_3x', catalog, formats: formatsFor('en'), now: dec(20) })

  it('follows the AC17 example across a level up', () => {
    const result = series([
      session(1, [set('knee_push_up', 10, 1, 1), set('knee_push_up', 10, 2, 1)]),
      session(3, [set('push_up', 6, 1, 3), set('push_up', 5, 2, 3)]),
    ])
    expect(result).toEqual([
      {
        chain: 'push',
        title: 'Push-up',
        points: [
          { date: 'Dec 1', exerciseSlug: 'knee_push_up', exercise: 'Knee Push-up', value: 10, best: '10 reps' },
          { date: 'Dec 3', exerciseSlug: 'push_up', exercise: 'Push-up', value: 6, best: '6 reps' },
        ],
      },
    ])
  })

  it('orders chains by Workout A then Workout B slots, others by title (AC15)', () => {
    const result = series([
      session(1, [
        set('side_plank', 20, 1, 1),
        set('plank', 20, 2, 1),
        set('dead_bug', 20, 3, 1),
        set('pike_push_up', 6, 4, 1),
        set('knee_push_up', 6, 5, 1),
        set('bodyweight_squat', 9, 6, 1),
        set('mountain_climbers', 30, 7, 1),
      ]),
    ])
    expect(result.map((s) => s.title)).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Plank',
      'Dead Bug',
      'Side Plank',
      'Mountain Climbers',
      'Pike Push-up',
    ])
  })

  it('takes the best set, and the later variant on a tie (AC17)', () => {
    const result = series([
      session(1, [
        set('knee_push_up', 3, 1, 1),
        set('incline_push_up', 7, 2, 1),
        set('incline_push_up', 6, 3, 1),
      ]),
      session(3, [set('knee_push_up', 6, 1, 3), set('incline_push_up', 6, 2, 3)]),
    ])
    expect(result[0]?.points.map((p) => [p.exercise, p.value])).toEqual([
      ['Incline Push-up', 7],
      ['Incline Push-up', 6],
    ])
  })

  it('titles a chain by the most recently logged exercise (AC16)', () => {
    const result = series([
      session(1, [set('knee_push_up', 8, 1, 1), set('incline_push_up', 6, 2, 1)]),
    ])
    expect(result[0]).toMatchObject({ title: 'Incline Push-up', points: [{ exercise: 'Knee Push-up' }] })
  })

  it('formats per-side and seconds results', () => {
    const result = series([
      session(1, [set('split_squat', 12, 1, 1), set('knee_side_plank', 20, 2, 1), set('plank', 25, 3, 1)]),
    ])
    expect(result.map((s) => s.points[0]?.best)).toEqual(['12 reps each side', '25 s', '20 s each side'])
  })

  it('adds no point for a workout without sets in a chain, and sorts workouts oldest first', () => {
    const result = series([
      session(5, [set('bodyweight_squat', 10, 1, 5)]),
      session(1, [set('bodyweight_squat', 9, 1, 1), set('knee_push_up', 6, 2, 1)]),
      session(3, []),
    ])
    expect(result.map((s) => [s.title, s.points.map((p) => p.date)])).toEqual([
      ['Bodyweight Squat', ['Dec 1', 'Dec 5']],
      ['Knee Push-up', ['Dec 1']],
    ])
  })
})

describe('progressSeries keeps unselected types (exercise types spec AC22)', () => {
  it('charts a chain whatever the selection: the series reads workouts only', () => {
    // Pike Push-up isn't in Beginner at all; a chart still appears for it.
    const result = progressSeries({
      sessions: [{ endedAt: dec(1, 11), sets: [{ exerciseSlug: 'pike_push_up', result: 6, createdAt: dec(1, 10) }] }],
      programSlug: 'beginner_3x',
      catalog,
      formats: formatsFor('en'),
      now: dec(20),
    })
    expect(result.map((s) => s.chain)).toEqual(['shoulder'])
  })
})

describe('progressSeries in Hebrew (Hebrew language support spec AC10, AC12, AC13)', () => {
  it('titles, names, best sets and dates come from the Hebrew catalog and formats', () => {
    const [result] = progressSeries({
      sessions: [
        { endedAt: dec(1, 11), sets: [{ exerciseSlug: 'split_squat', result: 12, createdAt: dec(1, 10) }] },
      ],
      programSlug: 'beginner_3x',
      catalog: catalogFor('he'),
      formats: formatsFor('he'),
      now: dec(20),
    })
    expect(result?.title).toBe('סקוואט מפוצל')
    expect(result?.points).toEqual([
      { date: '1 בדצמ׳', exerciseSlug: 'split_squat', exercise: 'סקוואט מפוצל', value: 12, best: '12 חזרות לכל צד' },
    ])
  })
})

// Choose individual exercises plan, decision 4.
describe('newVariantSlugs with picks', () => {
  const exercises = ['knee_push_up', 'superman'].map((slug) => {
    const found = catalog.exercises.find((e) => e.slug === slug)
    if (!found) throw new Error('test exercise missing')
    return found
  })
  const tag = (hasTrained: boolean, logged: string[]) =>
    [...newVariantSlugs({
      exercises,
      startingLevels: assignProgram(P1, catalog).chainLevels,
      loggedSlugs: new Set(logged),
      pickedSlugs: ['knee_push_up', 'superman'],
      hasTrained,
    })]

  it.each([
    ['before any workout: nothing', false, [], []],
    ['after training: the never-logged picks', true, ['superman'], ['knee_push_up']],
    ['after training, all logged: nothing', true, ['superman', 'knee_push_up'], []],
  ] as const)('%s', (_name, trained, logged, tagged) => {
    expect(tag(trained, [...logged])).toEqual(tagged)
  })
})
