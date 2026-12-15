import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { assignProgram, type ChainLevel, type PlacementResults } from './placement'
import { applyRetest, latestResults, retestDue } from './retest'

const P1: PlacementResults = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const P2: PlacementResults = { pushUpsMax: 10, squats60s: 35, plankSec: 60 }
const ADVANCED: PlacementResults = { pushUpsMax: 30, squats60s: 50, plankSec: 100 }
const levelsOf = (r: PlacementResults) => assignProgram(r, catalog).chainLevels
const withLevel = (levels: ChainLevel[], chain: string, level: number) =>
  levels.map((l) => (l.chain === chain ? { ...l, level } : l))

describe('applyRetest (retest spec AC7-AC9)', () => {
  it('AC8: raises push from the new placement and keeps the program', () => {
    const outcome = applyRetest({
      results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 },
      programSlug: 'beginner_3x',
      levels: levelsOf(P1),
      catalog,
    })
    expect(outcome).toEqual({
      programSlug: 'beginner_3x',
      programChanged: false,
      levels: [{ chain: 'push', level: 4 }],
      raised: [{ chain: 'push', fromLevel: 3, toLevel: 4 }],
    })
  })

  it('AC8: never lowers a level earned in workouts', () => {
    const outcome = applyRetest({
      results: P1,
      programSlug: 'beginner_3x',
      levels: withLevel(levelsOf(P1), 'push', 4),
      catalog,
    })
    expect(outcome).toMatchObject({ programChanged: false, levels: [], raised: [] })
  })

  it('AC7: lower results keep the program', () => {
    const outcome = applyRetest({ results: P1, programSlug: 'intermediate_3x', levels: levelsOf(P2), catalog })
    expect(outcome).toMatchObject({ programSlug: 'intermediate_3x', programChanged: false, levels: [], raised: [] })
  })

  it('AC7: an advanced user has no higher program', () => {
    const outcome = applyRetest({ results: ADVANCED, programSlug: 'advanced_3x', levels: levelsOf(ADVANCED), catalog })
    expect(outcome.programChanged).toBe(false)
  })

  it('AC9: moves up to intermediate with the higher of current and starting levels', () => {
    const outcome = applyRetest({ results: P2, programSlug: 'beginner_3x', levels: levelsOf(P1), catalog })
    expect(outcome.programSlug).toBe('intermediate_3x')
    expect(outcome.programChanged).toBe(true)
    expect(Object.fromEntries(outcome.levels.map((l) => [l.chain, l.level]))).toEqual({
      push: 4,
      squat: 3,
      plank: 3,
      hinge: 2,
      pull: 3,
      calves: 2,
      core_front: 2,
      side_plank: 2,
      shoulder: 1,
      climbers: 1,
      burpee: 1,
    })
  })

  it('AC9: keeps a higher current level, and lists raised chains in slot order without new chains', () => {
    const outcome = applyRetest({
      results: P2,
      programSlug: 'beginner_3x',
      levels: withLevel(levelsOf(P1), 'pull', 4),
      catalog,
    })
    expect(outcome.levels.find((l) => l.chain === 'pull')?.level).toBe(4)
    // Intermediate slot order: A push, squat, pull, hinge, plank, climbers; B shoulder, squat, pull, calves, core_front, side_plank, burpee.
    expect(outcome.raised.map((r) => r.chain)).toEqual([
      'push',
      'squat',
      'hinge',
      'plank',
      'calves',
      'core_front',
      'side_plank',
    ])
  })
})

describe('retestDue (retest spec AC1)', () => {
  // P1 assigned Dec 1 2026: week 5 starts Dec 29, week 9 Jan 26 2027, week 10 Feb 2 2027.
  const startedAt = new Date(2026, 11, 1, 9)
  const date = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

  it.each([
    { name: 'week 4, nothing', last: null, now: date(2026, 12, 28), due: false },
    { name: 'week 5, nothing', last: null, now: date(2026, 12, 29), due: true },
    { name: 'week 7, still not acted', last: null, now: date(2027, 1, 12), due: true },
    { name: '"Not now" Dec 29, same day', last: date(2026, 12, 29), now: date(2026, 12, 29), due: false },
    { name: '"Not now" Dec 29, week 9', last: date(2026, 12, 29), now: date(2027, 1, 26), due: false },
    { name: '"Not now" Dec 29, week 10', last: date(2026, 12, 29), now: date(2027, 2, 2), due: true },
    { name: 'retest in week 2, week 5', last: date(2026, 12, 10), now: date(2026, 12, 29), due: true },
    { name: 'retest Dec 30, Feb 1', last: date(2026, 12, 30), now: date(2027, 2, 1), due: false },
    { name: 'retest Dec 30, Feb 2', last: date(2026, 12, 30), now: date(2027, 2, 2), due: true },
    { name: 'acted in week 6, week 10', last: date(2027, 1, 5), now: date(2027, 2, 2), due: true },
  ])('$name', ({ last, now, due }) => {
    expect(retestDue({ startedAt, lastActedAt: last, now })).toBe(due)
  })
})

describe('applyRetest with a selection (exercise types spec AC23)', () => {
  it('uses the tests taken and leaves unselected chains alone', () => {
    // Beginner on Push and Pull only: push 14 alone is intermediate, so the program moves up.
    const outcome = applyRetest({
      results: { pushUpsMax: 14, squats60s: null, plankSec: null },
      programSlug: 'beginner_3x',
      levels: [
        { chain: 'push', level: 3 },
        { chain: 'pull', level: 1 },
        { chain: 'squat', level: 2 },
      ],
      catalog,
      types: ['push', 'pull'],
    })
    expect(outcome.programSlug).toBe('intermediate_3x')
    expect(outcome.levels).toEqual([
      { chain: 'push', level: 4 },
      { chain: 'pull', level: 3 },
    ])
    expect(outcome.levels.some((l) => l.chain === 'squat')).toBe(false)
  })

  it('same program: only the selected tested chains can rise', () => {
    const outcome = applyRetest({
      results: { pushUpsMax: null, squats60s: 35, plankSec: null },
      programSlug: 'beginner_3x',
      levels: [{ chain: 'squat', level: 2 }],
      catalog,
      types: ['squat'],
    })
    // Squats 35 alone is intermediate: the program moves up, squat to 3.
    expect(outcome.programSlug).toBe('intermediate_3x')
    expect(outcome.raised).toEqual([{ chain: 'squat', fromLevel: 2, toLevel: 3 }])
  })

  it('orders raised chains by the adapted program (Workout A, then B)', () => {
    // Intermediate with Pull and Shoulders: pull is on A, shoulder only on B.
    const outcome = applyRetest({
      results: { pushUpsMax: null, squats60s: null, plankSec: 95 },
      programSlug: 'intermediate_3x',
      levels: [
        { chain: 'pull', level: 1 },
        { chain: 'shoulder', level: 1 },
      ],
      catalog,
      types: ['shoulder', 'pull'],
    })
    expect(outcome.programSlug).toBe('advanced_3x')
    expect(outcome.raised.map((r) => r.chain)).toEqual(['pull', 'shoulder'])
  })
})

describe('latestResults (exercise types spec AC25)', () => {
  it("takes each test's latest result, from any kind of test, or null if never taken", () => {
    expect(
      latestResults([
        { pushUpsMax: 3, squats60s: null, plankSec: 25, takenAt: '2026-12-01T08:00:00.000Z' },
        { pushUpsMax: 9, squats60s: null, plankSec: null, takenAt: '2026-12-04T08:00:00.000Z', addedType: true },
        { pushUpsMax: null, squats60s: null, plankSec: 31, takenAt: '2026-12-02T08:00:00.000Z' },
      ]),
    ).toEqual({ pushUpsMax: 9, squats60s: null, plankSec: 31 })
  })
})

// Choose individual exercises plan, decision 11 (spec AC23).
describe('applyRetest with picks', () => {
  it('never sets or raises a picked chain, even with its placement test taken', () => {
    const outcome = applyRetest({
      results: { pushUpsMax: 14, squats60s: 35, plankSec: 30 },
      programSlug: 'beginner_3x',
      levels: levelsOf(P1),
      catalog,
      types: ['push', 'squat', 'plank', 'pull'],
      picks: ['push_up'],
    })
    expect(outcome.levels.some((l) => l.chain === 'push')).toBe(false)
    expect(outcome.raised.some((r) => r.chain === 'push')).toBe(false)
    expect(outcome.levels.find((l) => l.chain === 'squat')).toEqual({ chain: 'squat', level: 3 })
  })

  it('AC23: a program change keeps the picked chain and sets the Automatic chains', () => {
    const outcome = applyRetest({
      results: P2,
      programSlug: 'beginner_3x',
      levels: levelsOf(P1),
      catalog,
      types: ['push', 'squat', 'plank', 'pull'],
      picks: ['push_up'],
    })
    expect(outcome.programSlug).toBe('intermediate_3x')
    expect(outcome.programChanged).toBe(true)
    expect(outcome.levels.some((l) => l.chain === 'push')).toBe(false)
    expect(outcome.raised.some((r) => r.chain === 'push')).toBe(false)
    expect(Object.fromEntries(outcome.levels.map((l) => [l.chain, l.level]))).toEqual({ squat: 3, plank: 3, pull: 3 })
  })
})
