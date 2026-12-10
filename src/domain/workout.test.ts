import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { catalogFor } from '../i18n/catalog'
import { formatsFor } from '../i18n/formats'
import {
  currentStep,
  formatAmount,
  formatSummaryLines,
  isLastSlot,
  nextDayCode,
  summaryLines,
  type LoggedSet,
  type Rating,
  type SessionPlanEntry,
} from './workout'

const plan: SessionPlanEntry[] = [
  { position: 1, chain: 'squat', exerciseSlug: 'bodyweight_squat', baseSets: 2, sets: 2, target: 9 },
  { position: 2, chain: 'push', exerciseSlug: 'knee_push_up', baseSets: 2, sets: 2, target: 6 },
  { position: 3, chain: 'hinge', exerciseSlug: 'glute_bridge', baseSets: 2, sets: 2, target: 10 },
]

const set = (
  position: number,
  setNumber: number,
  result: number,
  rating: Rating | null = null,
  slug = plan.find((e) => e.position === position)?.exerciseSlug ?? '',
): LoggedSet => ({
  slotPosition: position,
  exerciseSlug: slug,
  setNumber,
  target: 0,
  result,
  rating,
  createdAt: '2026-12-01T09:00:00.000Z',
})

describe('currentStep (spec AC12-AC14, AC18, AC22)', () => {
  it.each<[string, LoggedSet[], number[], ReturnType<typeof currentStep>]>([
    ['first set', [], [], { kind: 'set', position: 1, setNumber: 1 }],
    ['mid-slot', [set(1, 1, 9)], [], { kind: 'set', position: 1, setNumber: 2 }],
    ['all logged, unrated → rating', [set(1, 1, 9), set(1, 2, 9)], [], { kind: 'rating', position: 1 }],
    [
      'rated → next slot',
      [set(1, 1, 9, 'good'), set(1, 2, 9, 'good')],
      [],
      { kind: 'set', position: 2, setNumber: 1 },
    ],
    [
      'skipped slot passed over',
      [set(1, 1, 9, 'good'), set(1, 2, 9, 'good'), set(2, 1, 3)],
      [2],
      { kind: 'set', position: 3, setNumber: 1 },
    ],
    [
      'after a switch, set numbers carry on',
      [set(1, 1, 9, 'good'), set(1, 2, 9, 'good'), set(2, 1, 4, null, 'knee_push_up')],
      [],
      { kind: 'set', position: 2, setNumber: 2 },
    ],
    [
      'all done',
      [1, 2, 3].flatMap((p) => [set(p, 1, 9, 'easy'), set(p, 2, 9, 'easy')]),
      [],
      { kind: 'done' },
    ],
  ])('%s', (_name, sets, skipped, expected) => {
    expect(currentStep(plan, sets, skipped)).toEqual(expected)
  })
})

describe('isLastSlot', () => {
  it('is true for the last slot, or when every later slot is skipped', () => {
    expect(isLastSlot(plan, [], 3)).toBe(true)
    expect(isLastSlot(plan, [], 2)).toBe(false)
    expect(isLastSlot(plan, [3], 2)).toBe(true)
  })
})

describe('formatAmount (spec AC6, AC26)', () => {
  it.each([
    [9, 'reps', false, '9 reps'],
    [12, 'reps', true, '12 reps each side'],
    [20, 'seconds', false, '20 s'],
    [20, 'seconds', true, '20 s each side'],
  ] as const)('%i %s per side %s → %s', (amount, measure, perSide, expected) => {
    expect(formatAmount(amount, measure, perSide, formatsFor('en'))).toBe(expected)
  })

  // Hebrew language support spec AC12.
  it.each([
    [9, 'reps', false, '9 חזרות'],
    [12, 'reps', true, '12 חזרות לכל צד'],
    [20, 'seconds', false, '20 שנ׳'],
    [20, 'seconds', true, '20 שנ׳ לכל צד'],
  ] as const)('Hebrew: %i %s per side %s → %s', (amount, measure, perSide, expected) => {
    expect(formatAmount(amount, measure, perSide, formatsFor('he'))).toBe(expected)
  })
})

describe('summaryLines (spec AC26)', () => {
  it('gives one line per exercise, a switched slot in two, and omits slots with no sets', () => {
    const sets = [
      set(2, 1, 4, 'good', 'knee_push_up'),
      set(1, 2, 8, 'good'),
      set(1, 1, 9, 'good'),
      set(2, 2, 6, 'good', 'incline_push_up'),
    ]
    expect(summaryLines(plan, sets)).toEqual([
      { exerciseSlug: 'bodyweight_squat', results: [9, 8] },
      { exerciseSlug: 'knee_push_up', results: [4] },
      { exerciseSlug: 'incline_push_up', results: [6] },
    ])
  })
})

describe('formatSummaryLines (history spec AC8, AC14; exercise illustrations AC7)', () => {
  it('writes each line with its unit and exercise, one per variant for a switched slot', () => {
    const sets = [set(1, 1, 9), set(1, 2, 8), set(2, 1, 4), set(2, 2, 6, null, 'incline_push_up')]
    expect(formatSummaryLines(plan, sets, catalog, formatsFor('en'))).toEqual([
      { exerciseSlug: 'bodyweight_squat', text: 'Bodyweight Squat: 9, 8 reps' },
      { exerciseSlug: 'knee_push_up', text: 'Knee Push-up: 4 reps' },
      { exerciseSlug: 'incline_push_up', text: 'Incline Push-up: 6 reps' },
    ])
  })

  it('uses "reps each side", "s" and "s each side"', () => {
    const timed: SessionPlanEntry[] = [
      { position: 1, chain: 'squat', exerciseSlug: 'split_squat', baseSets: 1, sets: 1, target: 12 },
      { position: 2, chain: 'plank', exerciseSlug: 'plank', baseSets: 1, sets: 1, target: 20 },
      { position: 3, chain: 'side_plank', exerciseSlug: 'side_plank', baseSets: 1, sets: 1, target: 20 },
    ]
    const sets = [1, 2, 3].map((position) => ({
      ...set(position, 1, 20),
      exerciseSlug: timed[position - 1]?.exerciseSlug ?? '',
    }))
    expect(formatSummaryLines(timed, sets, catalog, formatsFor('en')).map((line) => line.text)).toEqual([
      'Split Squat: 20 reps each side',
      'Plank: 20 s',
      'Side Plank: 20 s each side',
    ])
  })

  it('returns no lines without sets', () => {
    expect(formatSummaryLines(plan, [], catalog, formatsFor('en'))).toEqual([])
  })

  it('writes Hebrew names and units with the Hebrew catalog and formats (Hebrew language support spec AC11, AC12)', () => {
    const sets = [set(1, 1, 9), set(1, 2, 8)]
    expect(formatSummaryLines(plan, sets, catalogFor('he'), formatsFor('he'))).toEqual([
      { exerciseSlug: 'bodyweight_squat', text: 'סקוואט במשקל גוף: 9, 8 חזרות' },
    ])
  })
})

describe('nextDayCode (spec AC25)', () => {
  it('alternates A and B', () => {
    expect(nextDayCode('A')).toBe('B')
    expect(nextDayCode('B')).toBe('A')
  })
})

describe('plan order is the workout order (exercise types spec AC13)', () => {
  // An added slot (position 103) comes before the finisher (position 8).
  const adaptedPlan: SessionPlanEntry[] = [
    { position: 103, chain: 'hinge', exerciseSlug: 'glute_bridge', baseSets: 1, sets: 1, target: 10 },
    { position: 8, chain: 'climbers', exerciseSlug: 'mountain_climbers', baseSets: 1, sets: 1, target: 30 },
  ]
  const logged = (position: number, slug: string, result: number, rating: Rating | null = 'good'): LoggedSet => ({
    slotPosition: position,
    exerciseSlug: slug,
    setNumber: 1,
    target: 0,
    result,
    rating,
    createdAt: '2026-12-01T09:00:00.000Z',
  })

  it('currentStep starts with the added slot', () => {
    expect(currentStep(adaptedPlan, [], [])).toEqual({ kind: 'set', position: 103, setNumber: 1 })
    expect(currentStep(adaptedPlan, [logged(103, 'glute_bridge', 10)], [])).toEqual({
      kind: 'set',
      position: 8,
      setNumber: 1,
    })
  })

  it('isLastSlot: the finisher is last although its position is lower', () => {
    expect(isLastSlot(adaptedPlan, [], 103)).toBe(false)
    expect(isLastSlot(adaptedPlan, [], 8)).toBe(true)
    expect(isLastSlot(adaptedPlan, [8], 103)).toBe(true)
  })

  it('summaryLines lists the added slot before the finisher', () => {
    expect(
      summaryLines(adaptedPlan, [logged(8, 'mountain_climbers', 30), logged(103, 'glute_bridge', 10)]).map(
        (l) => l.exerciseSlug,
      ),
    ).toEqual(['glute_bridge', 'mountain_climbers'])
  })
})
