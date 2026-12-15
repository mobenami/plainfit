import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import {
  assignProgram,
  currentPlacement,
  firstPlacementFor,
  placementLevel,
  programLevelFor,
  type PlacementResults,
} from './placement'

const r = (pushUpsMax: number, squats60s: number, plankSec: number): PlacementResults => ({
  pushUpsMax,
  squats60s,
  plankSec,
})

const BEGINNER_OTHERS = { hinge: 1, pull: 1, calves: 1, core_front: 1, side_plank: 1 }
const INTERMEDIATE_OTHERS = {
  pull: 3,
  hinge: 2,
  climbers: 1,
  shoulder: 1,
  calves: 2,
  core_front: 2,
  side_plank: 2,
  burpee: 1,
}
const ADVANCED_OTHERS = {
  pull: 5,
  hinge: 3,
  burpee: 2,
  shoulder: 2,
  calves: 2,
  core_front: 3,
  side_plank: 2,
  climbers: 1,
}

describe('assignProgram (spec AC21)', () => {
  it.each([
    [r(0, 0, 0), 'beginner_3x', { push: 2, squat: 1, plank: 1, ...BEGINNER_OTHERS }],
    [r(3, 25, 40), 'beginner_3x', { push: 3, squat: 2, plank: 2, ...BEGINNER_OTHERS }],
    [r(5, 45, 90), 'beginner_3x', { push: 3, squat: 4, plank: 4, ...BEGINNER_OTHERS }],
    [r(6, 20, 30), 'intermediate_3x', { push: 4, squat: 2, plank: 2, ...INTERMEDIATE_OTHERS }],
    [r(10, 30, 60), 'intermediate_3x', { push: 4, squat: 3, plank: 3, ...INTERMEDIATE_OTHERS }],
    [r(24, 45, 90), 'intermediate_3x', { push: 5, squat: 4, plank: 4, ...INTERMEDIATE_OTHERS }],
    [r(25, 45, 90), 'advanced_3x', { push: 5, squat: 4, plank: 4, ...ADVANCED_OTHERS }],
    [r(41, 100, 200), 'advanced_3x', { push: 7, squat: 4, plank: 4, ...ADVANCED_OTHERS }],
  ])('%o → %s', (results, programSlug, levels) => {
    const assignment = assignProgram(results, catalog)
    expect(assignment.programSlug).toBe(programSlug)
    expect(Object.fromEntries(assignment.chainLevels.map((c) => [c.chain, c.level]))).toEqual(levels)
    // One level per chain, no duplicates.
    expect(new Set(assignment.chainLevels.map((c) => c.chain)).size).toBe(
      assignment.chainLevels.length,
    )
  })
})

describe('programLevelFor thresholds (spec AC22)', () => {
  it.each([
    [r(5, 45, 90), 'beginner'],
    [r(6, 45, 90), 'intermediate'],
    [r(10, 19, 60), 'beginner'],
    [r(10, 20, 60), 'intermediate'],
    [r(10, 30, 29), 'beginner'],
    [r(10, 30, 30), 'intermediate'],
    [r(24, 45, 90), 'intermediate'],
    [r(25, 45, 90), 'advanced'],
    [r(25, 44, 90), 'intermediate'],
    [r(25, 45, 89), 'intermediate'],
  ] as const)('%o → %s', (results, level) => {
    expect(programLevelFor(results)).toBe(level)
  })
})

describe('placementLevel boundaries (spec AC22)', () => {
  const rules = catalog.placementRules
  it.each([
    ['push', r(0, 0, 0), 2],
    ['push', r(1, 0, 0), 3],
    ['push', r(5, 0, 0), 3],
    ['push', r(6, 0, 0), 4],
    ['push', r(15, 0, 0), 4],
    ['push', r(16, 0, 0), 5],
    ['push', r(25, 0, 0), 5],
    ['push', r(26, 0, 0), 6],
    ['push', r(40, 0, 0), 6],
    ['push', r(41, 0, 0), 7],
    ['squat', r(0, 9, 0), 1],
    ['squat', r(0, 10, 0), 2],
    ['squat', r(0, 29, 0), 2],
    ['squat', r(0, 30, 0), 3],
    ['squat', r(0, 44, 0), 3],
    ['squat', r(0, 45, 0), 4],
    ['plank', r(0, 0, 19), 1],
    ['plank', r(0, 0, 20), 2],
    ['plank', r(0, 0, 44), 2],
    ['plank', r(0, 0, 45), 3],
    ['plank', r(0, 0, 89), 3],
    ['plank', r(0, 0, 90), 4],
  ])('%s with %o → level %i', (chain, results, level) => {
    expect(placementLevel(chain, results, rules)).toBe(level)
  })

  it('returns null for a chain without placement rules (slot default_level applies)', () => {
    expect(placementLevel('hinge', r(10, 30, 60), rules)).toBeNull()
  })

  it('throws when the rules leave a gap', () => {
    const gappy = rules.filter((rule) => !(rule.chain === 'push' && rule.minResult === 0))
    expect(() => placementLevel('push', r(0, 0, 0), gappy)).toThrow()
  })
})

describe('currentPlacement and firstPlacementFor (auth plan: placement after a merge)', () => {
  const BEGINNER = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
  const INTERMEDIATE = { pushUpsMax: 10, squats60s: 35, plankSec: 60 }
  const test = (takenAt: string, results: PlacementResults, toProgramSlug?: string) => ({
    ...results,
    takenAt,
    ...(toProgramSlug ? { retest: { toProgramSlug } } : {}),
  })
  const onDec1 = test('2026-12-01T08:00:00.000Z', BEGINNER)
  const onDec2Other = test('2026-12-02T08:00:00.000Z', INTERMEDIATE)
  const retestDec3 = test('2026-12-03T08:00:00.000Z', { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, 'beginner_3x')

  it.each([
    ['no tests', [], 'beginner_3x', null],
    ['one test', [onDec1], 'beginner_3x', onDec1],
    ['a newer test for another program is ignored', [onDec1, onDec2Other], 'beginner_3x', onDec1],
    ['a retest counts through the program it left', [onDec1, onDec2Other, retestDec3], 'beginner_3x', retestDec3],
    ['the newer of two for the program', [onDec1, test('2026-12-04T08:00:00.000Z', BEGINNER)], 'beginner_3x', test('2026-12-04T08:00:00.000Z', BEGINNER)],
    ['none for the program: the newest overall', [onDec1, onDec2Other], 'advanced_3x', onDec2Other],
  ])('currentPlacement: %s', (_name, tests, program, expected) => {
    expect(currentPlacement(tests, program, catalog)).toEqual(expected)
  })

  it.each([
    ['no tests', [], 'beginner_3x', null],
    ['one test', [onDec1], 'beginner_3x', onDec1],
    ['the current program\'s onboarding test, not an older one for another', [onDec2Other, test('2026-12-05T08:00:00.000Z', BEGINNER)], 'beginner_3x', test('2026-12-05T08:00:00.000Z', BEGINNER)],
    ['a retest is never the basis', [onDec2Other, retestDec3], 'beginner_3x', onDec2Other],
    ['none for the program: the earliest', [onDec1, onDec2Other], 'advanced_3x', onDec1],
  ])('firstPlacementFor: %s', (_name, tests, program, expected) => {
    expect(firstPlacementFor(tests, program, catalog)).toEqual(expected)
  })
})

describe('programLevelFor on the tests taken (exercise types spec AC7)', () => {
  const p = (pushUpsMax: number | null, squats60s: number | null, plankSec: number | null): PlacementResults => ({
    pushUpsMax,
    squats60s,
    plankSec,
  })
  it.each([
    [p(5, null, null), 'beginner'],
    [p(6, null, null), 'intermediate'],
    [p(24, null, null), 'intermediate'],
    [p(25, null, null), 'advanced'],
    [p(null, 19, null), 'beginner'],
    [p(null, 20, null), 'intermediate'],
    [p(null, 45, null), 'advanced'],
    [p(null, null, 29), 'beginner'],
    [p(null, null, 30), 'intermediate'],
    [p(null, null, 90), 'advanced'],
    [p(25, null, 90), 'advanced'],
    [p(25, null, 89), 'intermediate'],
    [p(24, 45, 90), 'intermediate'],
    [p(3, 50, 100), 'beginner'],
    [p(null, null, null), 'beginner'],
  ] as const)('%o → %s', (results, level) => {
    expect(programLevelFor(results)).toBe(level)
  })
})

describe('placementLevel for a test not taken (exercise types spec AC8)', () => {
  it('returns null, so the chain gets no placement level', () => {
    expect(placementLevel('push', { pushUpsMax: null, squats60s: 30, plankSec: 40 }, catalog.placementRules)).toBeNull()
  })
})

describe('assignProgram with a selection (exercise types spec AC8)', () => {
  it('levels only the chains of the adapted workouts', () => {
    const assignment = assignProgram({ pushUpsMax: 14, squats60s: null, plankSec: 45 }, catalog, ['push', 'plank', 'pull'])
    expect(assignment.programSlug).toBe('intermediate_3x')
    expect(Object.fromEntries(assignment.chainLevels.map((c) => [c.chain, c.level]))).toEqual({
      push: 4,
      pull: 3,
      plank: 3,
    })
  })

  it('gives an added slot\'s chain the default level it copies', () => {
    const assignment = assignProgram({ pushUpsMax: null, squats60s: null, plankSec: null }, catalog, ['shoulder'])
    expect(assignment).toEqual({ programSlug: 'beginner_3x', chainLevels: [{ chain: 'shoulder', level: 1 }] })
  })
})

describe('currentPlacement and firstPlacementFor skip tests for added types (exercise types plan)', () => {
  const onboarding = { pushUpsMax: null, squats60s: 30, plankSec: 45, takenAt: '2026-12-01T08:00:00.000Z' }
  const added = { pushUpsMax: 14, squats60s: null, plankSec: null, takenAt: '2026-12-05T08:00:00.000Z', addedType: true as const }

  it('currentPlacement ignores the newer added-type test', () => {
    expect(currentPlacement([onboarding, added], 'intermediate_3x', catalog)).toEqual(onboarding)
  })

  it('firstPlacementFor never uses an added-type test, even the earliest', () => {
    const earlyAdded = { ...added, takenAt: '2026-11-01T08:00:00.000Z' }
    expect(firstPlacementFor([earlyAdded, onboarding], 'intermediate_3x', catalog)).toEqual(onboarding)
  })
})

// Choose individual exercises plan, decision 2.
describe('assignProgram with picks', () => {
  it('a picked tested type gets its level only from its test; untested picked types none', () => {
    const tested = assignProgram({ pushUpsMax: 14, squats60s: null, plankSec: null }, catalog, ['push', 'pull', 'shoulder'], ['push_up', 'pike_push_up'])
    expect(tested.programSlug).toBe('intermediate_3x')
    expect(tested.chainLevels.find((c) => c.chain === 'push')).toEqual({ chain: 'push', level: 4 })
    expect(tested.chainLevels.some((c) => c.chain === 'shoulder')).toBe(false)
    expect(tested.chainLevels.some((c) => c.chain === 'pull')).toBe(true)
    const untested = assignProgram({ pushUpsMax: null, squats60s: null, plankSec: null }, catalog, ['push', 'pull'], ['knee_push_up'])
    expect(untested.programSlug).toBe('beginner_3x')
    expect(untested.chainLevels.some((c) => c.chain === 'push')).toBe(false)
  })
})
