import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import type { Equipment, ProgramSlot } from '../data/catalog/types'
import { adaptedDaySlots, pickedPosition } from './exerciseTypes'
import {
  applyBreak,
  applyDeload,
  endOfSessionChanges,
  initialTarget,
  isBreak,
  isDeloadWeek,
  planSession,
  pickedInitialTarget,
  pickedOutcome,
  prescribePickedSlot,
  prescribeSlot,
  programWeek,
  slotOutcome,
  type LastSlotSession,
} from './progression'
import type { LoggedSet, Rating, SessionPlanEntry } from './workout'

function slot(programSlug: string, dayCode: string, position: number): ProgramSlot {
  const found = catalog.programSlots.find(
    (s) => s.programSlug === programSlug && s.dayCode === dayCode && s.position === position,
  )
  if (!found) throw new Error('test slot missing')
  return found
}

// Beginner A: 1 squat (8-12), 2 push (6-10), 3 hinge (10-15), 4 pull (8-12), 5 plank (20-30 s).
const beginnerSquat = slot('beginner_3x', 'A', 1)
const beginnerPush = slot('beginner_3x', 'A', 2)
const beginnerHinge = slot('beginner_3x', 'A', 3)
const beginnerPull = slot('beginner_3x', 'A', 4)
const beginnerPlank = slot('beginner_3x', 'A', 5)
// Intermediate A: 1 push (8-12), 2 squat (8-12), 5 plank (30-45 s), 6 climbers finisher (30-40 s).
const intermediatePush = slot('intermediate_3x', 'A', 1)
const intermediateSquat = slot('intermediate_3x', 'A', 2)
const intermediatePlank = slot('intermediate_3x', 'A', 5)
const intermediateClimbers = slot('intermediate_3x', 'A', 6)
// Advanced A: 4 hinge, top level 3 (8-12, 3 sets).
const advancedHinge = slot('advanced_3x', 'A', 4)

describe('initialTarget (spec AC30)', () => {
  it.each([
    ['P1 squat 15 → 9', beginnerSquat, 15, 9],
    ['P1 push 3 → 1, clamped to 6', beginnerPush, 3, 6],
    ['P1 plank 25 → 16, clamped to 20', beginnerPlank, 25, 20],
    ['P2 push 10 → 6, clamped to 8', intermediatePush, 10, 8],
    ['P2 squat 35 → 22, clamped to 12', intermediateSquat, 35, 12],
    ['P2 plank 60 → 39', intermediatePlank, 60, 39],
    ['65% of 20 is exactly 13', beginnerHinge, 20, 13],
  ])('%s', (_name, range, value, expected) => {
    expect(initialTarget(range, value)).toBe(expected)
  })

  it.each([
    ['hinge, no placement test', beginnerHinge, 10],
    ['pull, no placement test', beginnerPull, 8],
    ['finisher', intermediateClimbers, 30],
  ])('uses target_min for %s', (_name, range, expected) => {
    expect(initialTarget(range, null)).toBe(expected)
  })
})

describe('slotOutcome (spec AC31)', () => {
  const push = beginnerPush // 6-10
  it.each<[string, number, number[], Rating | null, ReturnType<typeof slotOutcome>]>([
    ['T 6, 6 6 Good → 7', 6, [6, 6], 'good', { kind: 'target', target: 7 }],
    ['T 6, 6 7 Easy → 8', 6, [6, 7], 'easy', { kind: 'target', target: 8 }],
    ['T 9, 9 9 Easy → capped at 10', 9, [9, 9], 'easy', { kind: 'target', target: 10 }],
    ['T 9, 9 9 Good → 10', 9, [9, 9], 'good', { kind: 'target', target: 10 }],
    ['T 8, 8 8 Hard → 8', 8, [8, 8], 'hard', { kind: 'target', target: 8 }],
    ['T 8, 8 7 missed by 1 → 8', 8, [8, 7], 'good', { kind: 'target', target: 8 }],
    ['T 8, 8 6 missed by 2 → 8', 8, [8, 6], 'easy', { kind: 'target', target: 8 }],
    ['T 8, 8 5 missed by 3 → 6', 8, [8, 5], 'good', { kind: 'target', target: 6 }],
    ['T 7, 7 4 → 5, clamped to 6', 7, [7, 4], 'good', { kind: 'target', target: 6 }],
    ['T 6, 6 3 at target_min → drop', 6, [6, 3], 'good', { kind: 'drop' }],
    ['all at target_max → max', 9, [10, 10], 'hard', { kind: 'max' }],
    ['above target_max → max', 6, [12, 11], 'good', { kind: 'max' }],
    ['one set at max, one below → not max', 9, [10, 9], 'good', { kind: 'target', target: 10 }],
    ['single logged set, hit → +1 (AC35)', 6, [6], 'good', { kind: 'target', target: 7 }],
    ['no rating counts as good', 6, [6, 6], null, { kind: 'target', target: 7 }],
  ])('%s', (_name, target, results, rating, expected) => {
    expect(slotOutcome({ target, results, rating }, push)).toEqual(expected)
  })

  it('works the same for seconds: Plank T 20, 20 21 Good → 21', () => {
    expect(slotOutcome({ target: 20, results: [20, 21], rating: 'good' }, beginnerPlank)).toEqual({
      kind: 'target',
      target: 21,
    })
  })

  it('throws without a logged set', () => {
    expect(() => slotOutcome({ target: 6, results: [], rating: 'good' }, push)).toThrow()
  })
})

const last = (over: Partial<LastSlotSession>): LastSlotSession => ({
  target: 6,
  results: [6, 6],
  rating: 'good',
  baseSets: 2,
  tooHard: false,
  ...over,
})

describe('prescribeSlot (spec AC30-AC36)', () => {
  it('starts from the placement result without history', () => {
    expect(
      prescribeSlot({ slot: beginnerSquat, level: 2, topLevel: 5, placementValue: 15, last: null }),
    ).toEqual({ target: 9, baseSets: 2 })
  })

  it('follows the last session', () => {
    expect(
      prescribeSlot({ slot: beginnerPush, level: 3, topLevel: 7, placementValue: null, last: last({}) }),
    ).toEqual({ target: 7, baseSets: 2 })
  })

  it('adds a set at the top level and restarts at target_min (AC32)', () => {
    expect(
      prescribeSlot({
        slot: advancedHinge,
        level: 3,
        topLevel: 3,
        placementValue: null,
        last: last({ target: 11, results: [12, 12, 12], baseSets: 3 }),
      }),
    ).toEqual({ target: 8, baseSets: 4 })
  })

  it('caps the extra sets at 5 (AC32)', () => {
    expect(
      prescribeSlot({
        slot: advancedHinge,
        level: 3,
        topLevel: 3,
        placementValue: null,
        last: last({ target: 11, results: [12, 12, 12, 12, 12], baseSets: 5 }),
      }),
    ).toEqual({ target: 8, baseSets: 5 })
  })

  it('keeps the extra sets while the level stays', () => {
    expect(
      prescribeSlot({
        slot: advancedHinge,
        level: 3,
        topLevel: 3,
        placementValue: null,
        last: last({ target: 8, results: [8, 8, 8, 8], baseSets: 4 }),
      }),
    ).toEqual({ target: 9, baseSets: 4 })
  })

  it('stays at target_min at level 1 after a drop (AC33)', () => {
    expect(
      prescribeSlot({
        slot: beginnerPull,
        level: 1,
        topLevel: 5,
        placementValue: null,
        last: last({ target: 8, results: [8, 4] }),
      }),
    ).toEqual({ target: 8, baseSets: 2 })
  })

  it('after "Too hard / pain", all at target_max gives target_max, same level (AC34)', () => {
    expect(
      prescribeSlot({
        slot: beginnerPush,
        level: 2,
        topLevel: 7,
        placementValue: null,
        last: last({ results: [10, 10], tooHard: true }),
      }),
    ).toEqual({ target: 10, baseSets: 2 })
  })

  it('after "Too hard / pain", a bad miss at target_min stays at target_min (AC34)', () => {
    expect(
      prescribeSlot({
        slot: beginnerPush,
        level: 2,
        topLevel: 7,
        placementValue: null,
        last: last({ results: [6, 2], tooHard: true }),
      }),
    ).toEqual({ target: 6, baseSets: 2 })
  })

  it('maxed at a top the bar has since raised keeps the extra set, with no reset (pull-up bar AC10)', () => {
    // Table Inverted Row maxed at 5 sets without the bar, then the bar was checked.
    expect(
      prescribeSlot({
        slot: beginnerPull,
        level: 5,
        topLevel: 8,
        placementValue: null,
        last: last({ results: [12, 12, 12, 12, 12], baseSets: 5, topLevel: 5 }),
      }),
    ).toEqual({ target: beginnerPull.targetMin, baseSets: 5 })
    expect(
      prescribeSlot({
        slot: beginnerPull,
        level: 5,
        topLevel: 8,
        placementValue: null,
        last: last({ results: [12, 12], baseSets: 2, topLevel: 5 }),
      }),
    ).toEqual({ target: beginnerPull.targetMin, baseSets: 3 })
  })

  it('maxed below the top the last session had restarts the slot (a level up followed)', () => {
    expect(
      prescribeSlot({
        slot: beginnerPull,
        level: 5,
        topLevel: 8,
        placementValue: null,
        last: last({ results: [12, 12], baseSets: 3, topLevel: 8 }),
      }),
    ).toEqual({ target: beginnerPull.targetMin, baseSets: beginnerPull.sets })
  })

  it('uses the same rules for finishers and per-side slots (AC36)', () => {
    expect(
      prescribeSlot({
        slot: intermediateClimbers,
        level: 1,
        topLevel: 1,
        placementValue: null,
        last: last({ target: 30, results: [30, 31], rating: 'easy' }),
      }),
    ).toEqual({ target: 32, baseSets: 2 })
    expect(
      prescribeSlot({
        slot: intermediateSquat,
        level: 3,
        topLevel: 5,
        placementValue: null,
        last: last({ target: 12, results: [12, 10, 12], baseSets: 3 }),
      }),
    ).toEqual({ target: 12, baseSets: 3 })
  })
})

describe('isBreak (spec AC37)', () => {
  const now = new Date(2026, 11, 8, 9)
  it.each<[string, Date | null, boolean]>([
    ['first workout', null, false],
    ['6 days', new Date(2026, 11, 2, 9), false],
    ['exactly 7 days', new Date(2026, 11, 1, 9), true],
    ['7 calendar days, under 7×24 h', new Date(2026, 11, 1, 23), true],
    ['10 days', new Date(2026, 10, 28, 9), true],
  ])('%s → %s', (_name, lastEnded, expected) => {
    expect(isBreak(lastEnded, now)).toBe(expected)
  })

  it('counts calendar days: Dec 1 23:00 → Dec 8 00:30', () => {
    expect(isBreak(new Date(2026, 11, 1, 23), new Date(2026, 11, 8, 0, 30))).toBe(true)
  })
})

describe('applyBreak (spec AC37)', () => {
  it.each([
    ['11 → 9', beginnerSquat, 11, 9],
    ['6 → 5, clamped to 6', beginnerPush, 6, 6],
    ['12 → 10', beginnerSquat, 12, 10],
  ])('%s', (_name, range, target, expected) => {
    expect(applyBreak(target, range)).toBe(expected)
  })
})

describe('programWeek and isDeloadWeek (spec AC38)', () => {
  const start = new Date(2026, 11, 1, 9)
  it.each([
    [new Date(2026, 11, 1, 20), 1, false],
    [new Date(2026, 11, 7, 23), 1, false],
    [new Date(2026, 11, 8, 6), 2, false],
    [new Date(2026, 11, 28, 9), 4, false],
    [new Date(2026, 11, 29, 9), 5, true],
    [new Date(2026, 11, 30, 9), 5, true],
    [new Date(2027, 0, 5, 9), 6, false],
    [new Date(2027, 0, 26, 9), 9, false],
    [new Date(2027, 1, 2, 9), 10, true],
  ])('%s → week %i', (now, week, deload) => {
    expect(programWeek(start, now)).toBe(week)
    expect(isDeloadWeek(week)).toBe(deload)
  })

  it.each([
    [2, 1],
    [1, 1],
    [4, 3],
  ])('deload %i sets → %i', (sets, expected) => {
    expect(applyDeload(sets)).toBe(expected)
  })
})

describe('planSession (spec AC30, AC37, AC38)', () => {
  const p1Slots = [1, 2, 3, 4, 5].map((position) => slot('beginner_3x', 'A', position))
  const p1 = (s: ProgramSlot) => {
    const levels: Record<string, [number, number | null]> = {
      squat: [2, 15],
      push: [3, 3],
      hinge: [1, null],
      pull: [1, null],
      plank: [2, 25],
    }
    const found = levels[s.chain]
    if (!found) throw new Error('test chain missing')
    const [level, placementValue] = found
    return { slot: s, level, placementValue, last: null }
  }

  it('gives P1 Workout A its first plan', () => {
    const plan = planSession(p1Slots.map(p1), { onBreak: false, deload: false, equipment: [] }, catalog)
    expect(plan.map((e) => [e.exerciseSlug, e.target, e.sets])).toEqual([
      ['bodyweight_squat', 9, 2],
      ['knee_push_up', 6, 2],
      ['glute_bridge', 10, 2],
      ['superman', 8, 2],
      ['plank', 20, 2],
    ])
  })

  it('reduces targets on a break and sets in a deload week, keeping the base', () => {
    const plan = planSession(
      [{ slot: beginnerSquat, level: 2, placementValue: null, last: last({ target: 10, results: [10, 10] }) }],
      { onBreak: true, deload: true, equipment: [] },
      catalog,
    )
    expect(plan[0]).toMatchObject({ target: 9, sets: 1, baseSets: 2 })
  })
})

describe('endOfSessionChanges (spec AC19, AC32-AC35)', () => {
  const entry = (over: Partial<SessionPlanEntry>): SessionPlanEntry => ({
    position: 2,
    chain: 'push',
    exerciseSlug: 'knee_push_up',
    baseSets: 2,
    sets: 2,
    target: 9,
    ...over,
  })
  const set = (position: number, slug: string, result: number, rating: Rating | null = 'good'): LoggedSet => ({
    slotPosition: position,
    exerciseSlug: slug,
    setNumber: 1,
    target: 0,
    result,
    rating,
    createdAt: '2026-12-01T09:00:00.000Z',
  })
  const slots = [1, 2, 3, 4, 5].map((position) => slot('beginner_3x', 'A', position))
  const run = (input: {
    plan: SessionPlanEntry[]
    sets: LoggedSet[]
    skipped?: number[]
    recorded?: Parameters<typeof endOfSessionChanges>[0]['recorded']
    slotList?: ProgramSlot[]
  }) =>
    endOfSessionChanges(
      {
        plan: input.plan,
        slots: input.slotList ?? slots,
        sets: input.sets,
        skipped: input.skipped ?? [],
        recorded: input.recorded ?? [],
      },
      catalog,
    )

  it('choose individual exercises AC16, AC20: a picked slot gets no level change and no card; the automatic slot keeps its own', () => {
    const picked = { ...slot('beginner_3x', 'A', 2), position: 1003 }
    expect(
      run({
        plan: [entry({ position: 1003 }), entry({})],
        sets: [set(1003, 'knee_push_up', 12), set(1003, 'knee_push_up', 12), set(2, 'knee_push_up', 10), set(2, 'knee_push_up', 10)],
        slotList: [...slots, picked],
      }).levels,
    ).toEqual([{ chain: 'push', level: 4 }])
    expect(
      run({ plan: [entry({ position: 1003 })], sets: [set(1003, 'knee_push_up', 12)], slotList: [...slots, picked] }),
    ).toEqual({ levels: [], changes: [] })
  })

  it('levels up below the top: Knee Push-up → Push-up', () => {
    expect(
      run({ plan: [entry({})], sets: [set(2, 'knee_push_up', 10), set(2, 'knee_push_up', 10)] }),
    ).toEqual({
      levels: [{ chain: 'push', level: 4 }],
      changes: [{ kind: 'up', position: 2, chain: 'push', fromSlug: 'knee_push_up', toSlug: 'push_up' }],
    })
  })

  it('adds a set at the top level', () => {
    const plan = [
      entry({ position: 4, chain: 'hinge', exerciseSlug: 'elevated_single_leg_hip_thrust', baseSets: 3, sets: 3, target: 11 }),
    ]
    const sets = [12, 12, 12].map((r) => set(4, 'elevated_single_leg_hip_thrust', r))
    expect(run({ plan, sets, slotList: [advancedHinge] })).toEqual({
      levels: [],
      changes: [
        { kind: 'extra-set', position: 4, chain: 'hinge', exerciseSlug: 'elevated_single_leg_hip_thrust', sets: 4 },
      ],
    })
  })

  it('makes no extra-set card at 5 sets', () => {
    const plan = [
      entry({ position: 4, chain: 'hinge', exerciseSlug: 'elevated_single_leg_hip_thrust', baseSets: 5, sets: 5, target: 11 }),
    ]
    const sets = [12, 12, 12, 12, 12].map((r) => set(4, 'elevated_single_leg_hip_thrust', r))
    expect(run({ plan, sets, slotList: [advancedHinge] })).toEqual({ levels: [], changes: [] })
  })

  it('levels down above level 1: Knee Push-up → Incline Push-up', () => {
    expect(
      run({ plan: [entry({ target: 6 })], sets: [set(2, 'knee_push_up', 6), set(2, 'knee_push_up', 3)] }),
    ).toEqual({
      levels: [{ chain: 'push', level: 2 }],
      changes: [{ kind: 'down', position: 2, chain: 'push', fromSlug: 'knee_push_up', toSlug: 'incline_push_up' }],
    })
  })

  it('changes nothing at level 1: Superman 8, 4', () => {
    const plan = [entry({ position: 4, chain: 'pull', exerciseSlug: 'superman', target: 8 })]
    expect(run({ plan, sets: [set(4, 'superman', 8), set(4, 'superman', 4)] })).toEqual({
      levels: [],
      changes: [],
    })
  })

  it('ignores a slot that used "Too hard / pain" (AC19)', () => {
    const plan = [entry({ exerciseSlug: 'incline_push_up', target: 6 })]
    expect(
      run({
        plan,
        sets: [set(2, 'incline_push_up', 10), set(2, 'incline_push_up', 10)],
        recorded: [{ kind: 'too-hard', position: 2, chain: 'push', fromSlug: 'knee_push_up', toSlug: 'incline_push_up' }],
      }),
    ).toEqual({ levels: [], changes: [] })
  })

  it('ignores a skipped slot and a slot with no sets', () => {
    expect(run({ plan: [entry({})], sets: [set(2, 'knee_push_up', 10)], skipped: [2] })).toEqual({
      levels: [],
      changes: [],
    })
    expect(run({ plan: [entry({})], sets: [] })).toEqual({ levels: [], changes: [] })
  })

  it('judges a partial exercise on its logged sets (AC35)', () => {
    const plan = [entry({ sets: 3 })]
    expect(run({ plan, sets: [set(2, 'knee_push_up', 10), set(2, 'knee_push_up', 10)] }).changes).toHaveLength(1)
  })
})

describe('planSession and endOfSessionChanges with an added slot (exercise types spec AC13)', () => {
  // Advanced B with Hips + Finishers: Hips is added at position 103, before the
  // finisher at position 8.
  const adapted = adaptedDaySlots('advanced_3x', 'B', ['hinge', 'finishers'], catalog)

  it('planSession keeps the workout order, not position order', () => {
    const plan = planSession(
      adapted.map((s) => ({ slot: s, level: s.chain === 'hinge' ? 2 : 1, placementValue: null, last: null })),
      { onBreak: false, deload: false, equipment: [] },
      catalog,
    )
    expect(plan.map((e) => [e.position, e.exerciseSlug, e.target, e.sets])).toEqual([
      [103, 'single_leg_glute_bridge', 8, 3],
      [8, 'mountain_climbers', 30, 3],
    ])
  })

  it('endOfSessionChanges applies progression to the added slot and lists changes in plan order', () => {
    const plan: SessionPlanEntry[] = [
      { position: 103, chain: 'hinge', exerciseSlug: 'single_leg_glute_bridge', baseSets: 3, sets: 3, target: 12 },
      { position: 8, chain: 'climbers', exerciseSlug: 'mountain_climbers', baseSets: 3, sets: 3, target: 45 },
    ]
    const logged = (position: number, slug: string, result: number): LoggedSet => ({
      slotPosition: position,
      exerciseSlug: slug,
      setNumber: 1,
      target: 0,
      result,
      rating: 'good',
      createdAt: '2026-12-01T09:00:00.000Z',
    })
    const result = endOfSessionChanges(
      {
        plan,
        slots: adapted,
        sets: [logged(103, 'single_leg_glute_bridge', 12), logged(8, 'mountain_climbers', 45)],
        skipped: [],
        recorded: [],
      },
      catalog,
    )
    expect(result.levels).toEqual([{ chain: 'hinge', level: 3 }])
    expect(result.changes.map((c) => [c.kind, c.position])).toEqual([
      ['up', 103],
      ['extra-set', 8],
    ])
  })
})

describe('progression with a pull-up bar (pull-up bar spec AC9-AC12, AC14)', () => {
  // Advanced A: 3 pull, 4 sets, 6-12.
  const advancedPull = slot('advanced_3x', 'A', 3)
  const pullSet = (slug: string, result: number): LoggedSet => ({
    slotPosition: 3,
    exerciseSlug: slug,
    setNumber: 1,
    target: 0,
    result,
    rating: 'good',
    createdAt: '2026-12-01T09:00:00.000Z',
  })
  const pullEntry = (over: Partial<SessionPlanEntry>): SessionPlanEntry => ({
    position: 3,
    chain: 'pull',
    exerciseSlug: 'table_inverted_row',
    baseSets: 4,
    sets: 4,
    target: 10,
    ...over,
  })
  const end = (entry: SessionPlanEntry, results: number[]) =>
    endOfSessionChanges(
      {
        plan: [entry],
        slots: [advancedPull],
        sets: results.map((r) => pullSet(entry.exerciseSlug, r)),
        skipped: [],
        recorded: [],
      },
      catalog,
    )
  const maxed = [12, 12, 12, 12]
  const plan = (level: number, equipment: Equipment[], lastSession: LastSlotSession | null = null) =>
    planSession([{ slot: advancedPull, level, placementValue: null, last: lastSession }], { onBreak: false, deload: false, equipment }, catalog)

  it('stored 7 without the bar plans Table Inverted Row at target_min, with top 5 (AC12)', () => {
    expect(plan(7, [])[0]).toMatchObject({ exerciseSlug: 'table_inverted_row', target: 6, sets: 4, topLevel: 5 })
  })

  it('stored 7 with the bar plans Negative Pull-up, with top 8', () => {
    expect(plan(7, ['pull_up_bar'])[0]).toMatchObject({ exerciseSlug: 'negative_pull_up', target: 6, topLevel: 8 })
  })

  it('without the bar, a maxed level 5 earns +1 set at target_min next time (AC10)', () => {
    expect(plan(5, [], last({ target: 12, results: maxed, baseSets: 4 }))[0]).toMatchObject({
      exerciseSlug: 'table_inverted_row',
      target: 6,
      baseSets: 5,
    })
  })

  it('level 5 maxed with the bar at the start levels up to Scapular Pull-up (AC9)', () => {
    expect(end(pullEntry({ topLevel: 8 }), maxed)).toEqual({
      levels: [{ chain: 'pull', level: 6 }],
      changes: [{ kind: 'up', position: 3, chain: 'pull', fromSlug: 'table_inverted_row', toSlug: 'scapular_pull_up' }],
    })
  })

  it('level 5 maxed without the bar at the start adds a set, even though the chain goes to 8 (AC10, AC14)', () => {
    expect(end(pullEntry({ topLevel: 5 }), maxed)).toEqual({
      levels: [],
      changes: [{ kind: 'extra-set', position: 3, chain: 'pull', exerciseSlug: 'table_inverted_row', sets: 5 }],
    })
  })

  it('a plan from before the bar (no topLevel) assumes no bar: level 5 maxed adds a set', () => {
    expect(end(pullEntry({}), maxed).changes).toEqual([
      { kind: 'extra-set', position: 3, chain: 'pull', exerciseSlug: 'table_inverted_row', sets: 5 },
    ])
  })

  it('Pull-up (8) maxed adds a set: it is the top (AC11)', () => {
    expect(end(pullEntry({ exerciseSlug: 'pull_up', topLevel: 8 }), maxed).changes).toEqual([
      { kind: 'extra-set', position: 3, chain: 'pull', exerciseSlug: 'pull_up', sets: 5 },
    ])
  })

  it('missed by 3 at target_min on Scapular Pull-up levels down to 5 (AC11)', () => {
    expect(end(pullEntry({ exerciseSlug: 'scapular_pull_up', target: 6, topLevel: 8 }), [6, 6, 6, 3])).toEqual({
      levels: [{ chain: 'pull', level: 5 }],
      changes: [{ kind: 'down', position: 3, chain: 'pull', fromSlug: 'scapular_pull_up', toSlug: 'table_inverted_row' }],
    })
  })

  it('a drop on the shown level 5 (stored 7, no bar) goes to 4 (AC12)', () => {
    expect(end(pullEntry({ target: 6, topLevel: 5 }), [6, 6, 6, 3]).levels).toEqual([{ chain: 'pull', level: 4 }])
  })
})

// --- Choose individual exercises: picked slots (choose individual exercises spec AC14, AC17-AC19) ---

const r8to12 = { targetMin: 8, targetMax: 12 }

describe('pickedInitialTarget (AC17)', () => {
  it.each([
    [r8to12, 20, 13],
    [r8to12, 6, 8],
    [r8to12, 30, 19],
    [{ targetMin: 20, targetMax: 30 }, 25, 20],
    [r8to12, null, 8],
    [r8to12, 0, 8],
  ] as const)('range %o, test %s → %i', (range, value, target) => {
    expect(pickedInitialTarget(range, value)).toBe(target)
  })
})

describe('pickedOutcome (AC18)', () => {
  it.each([
    [8, [8, 8, 8], 'good', 9],
    [12, [12, 12, 12], 'good', 13],
    [12, [13, 12, 12], 'easy', 14],
    [15, [15, 15, 15], 'hard', 15],
    [15, [15, 14, 13], 'good', 15],
    [15, [15, 15, 14], 'good', 15],
    [15, [15, 15, 12], 'good', 13],
    [9, [9, 6, 6], 'good', 8],
    [8, [5, 5, 5], 'good', 8],
    [12, [12, 12], null, 13],
  ] as const)('T %i, sets %o, %s → %i', (target, results, rating, next) => {
    expect(pickedOutcome({ target, results: [...results], rating }, r8to12)).toBe(next)
  })

  it('seconds work the same: 30-40 s, T 40, 40 40 → 41', () => {
    expect(pickedOutcome({ target: 40, results: [40, 40], rating: 'good' }, { targetMin: 30, targetMax: 40 })).toBe(41)
  })

  it('throws without a logged set', () => {
    expect(() => pickedOutcome({ target: 8, results: [], rating: null }, r8to12)).toThrow()
  })
})

describe('prescribePickedSlot (AC17-AC19)', () => {
  const slotA = slot('intermediate_3x', 'A', 1)
  const done = (over: Partial<{ target: number; results: number[]; skipped: boolean }>) => ({
    target: 10, results: [10, 10, 10], rating: 'good' as const, skipped: false, ...over,
  })

  it('starts from 65% of the test without history; sets never change', () => {
    expect(prescribePickedSlot({ slot: slotA, testValue: 20, last: null })).toEqual({ target: 13, baseSets: 3, lighter: false })
    expect(prescribePickedSlot({ slot: slotA, testValue: null, last: done({}) })).toEqual({ target: 11, baseSets: 3, lighter: false })
  })

  it.each([
    [12, 8, false],
    [9, 8, false],
    [8, 8, true],
  ] as const)('AC19: a skip at T %i → target %i, one set fewer %s', (target, next, lighter) => {
    expect(prescribePickedSlot({ slot: slotA, testValue: 20, last: done({ target, results: [5], skipped: true }) })).toEqual({
      target: next, baseSets: 3, lighter,
    })
  })
})

describe('planSession with a picked slot (AC14, AC19)', () => {
  const base = slot('intermediate_3x', 'A', 1)
  const knee = catalog.exercises.find((e) => e.slug === 'knee_push_up')
  if (!knee) throw new Error('test exercise missing')
  const picked = { ...base, position: pickedPosition(knee) }
  const input = (last: Parameters<typeof prescribePickedSlot>[0]['last']) => ({
    slot: picked,
    picked: { exerciseSlug: 'knee_push_up', testValue: 20, last },
  })
  const plan = (last: Parameters<typeof prescribePickedSlot>[0]['last'], options: { onBreak?: boolean; deload?: boolean } = {}) =>
    planSession([input(last)], { onBreak: false, deload: false, equipment: [], ...options }, catalog)[0]

  it('plans the picked exercise itself, with no top level', () => {
    expect(plan(null)).toEqual({ position: 1003, chain: 'push', exerciseSlug: 'knee_push_up', baseSets: 3, sets: 3, target: 13 })
  })

  it('deload takes a set, the break takes 85% at least target_min', () => {
    expect(plan(null, { deload: true })).toMatchObject({ sets: 2, baseSets: 3 })
    expect(plan(null, { onBreak: true })).toMatchObject({ target: 11 })
    expect(plan({ target: 9, results: [9, 9, 9], rating: 'hard', skipped: false }, { onBreak: true })).toMatchObject({ target: 8 })
  })

  it('a skip at target_min: one set fewer, and with deload too, at least one', () => {
    const skip = { target: 8, results: [], rating: null, skipped: true }
    expect(plan(skip)).toMatchObject({ target: 8, sets: 2, baseSets: 3 })
    expect(plan(skip, { deload: true })).toMatchObject({ sets: 1 })
  })
})
