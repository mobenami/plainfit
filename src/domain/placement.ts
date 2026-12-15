// Program assignment and starting levels from the placement test.
// Rules: SPEC.md "User flow" step 2 and the header of supabase/seed.sql.

import type { Catalog, PlacementRule, PlacementTest, ProgramLevel } from '../data/catalog/types'
import { ALL_TYPES, pickedTypes, programSlots, typeOfSlot, type ExerciseType } from './exerciseTypes'

/** One placement test's results. null: that test wasn't taken (exercise types spec AC3). */
export interface PlacementResults {
  pushUpsMax: number | null
  squats60s: number | null
  plankSec: number | null
}

export interface ChainLevel {
  chain: string
  level: number
}

export interface Assignment {
  programSlug: string
  chainLevels: ChainLevel[]
}

/** Each test's beginner line (below it: beginner) and advanced line (at or above it). */
const LINES: { field: keyof PlacementResults; beginnerBelow: number; advancedFrom: number }[] = [
  { field: 'pushUpsMax', beginnerBelow: 6, advancedFrom: 25 },
  { field: 'squats60s', beginnerBelow: 20, advancedFrom: 45 },
  { field: 'plankSec', beginnerBelow: 30, advancedFrom: 90 },
]

/**
 * SPEC.md step 2 on the tests taken only (exercise types spec AC7): beginner
 * if any is below its line, advanced if every one meets its line, else
 * intermediate. No test taken: beginner.
 */
export function programLevelFor(r: PlacementResults): ProgramLevel {
  const taken = LINES.flatMap((line) => {
    const value = r[line.field]
    return value === null ? [] : [{ value, line }]
  })
  if (taken.length === 0) return 'beginner'
  if (taken.some(({ value, line }) => value < line.beginnerBelow)) return 'beginner'
  if (taken.every(({ value, line }) => value >= line.advancedFrom)) return 'advanced'
  return 'intermediate'
}

const RESULT_FOR_TEST: Record<PlacementTest, keyof PlacementResults> = {
  push_ups_max: 'pushUpsMax',
  squats_60s: 'squats60s',
  plank_sec: 'plankSec',
}

/**
 * The rule's start level for this chain and result, or null if no rule covers
 * the chain or its test wasn't taken.
 */
export function placementLevel(
  chain: string,
  results: PlacementResults,
  rules: PlacementRule[],
): number | null {
  const chainRules = rules.filter((rule) => rule.chain === chain)
  if (chainRules.length === 0) return null
  const first = chainRules[0]
  if (first && results[RESULT_FOR_TEST[first.test]] === null) return null
  const match = chainRules.find((rule) => {
    const value = results[RESULT_FOR_TEST[rule.test]]
    return value !== null && value >= rule.minResult && (rule.maxResult === null || value <= rule.maxResult)
  })
  if (!match) throw new Error(`No placement rule for chain ${chain} matches the results`)
  return match.startLevel
}

/**
 * The program for the results and a starting level for every chain of its
 * workouts as adapted to `types` (exercise types spec AC8): the placement
 * level for a tested chain, else the slot's default level (an added slot's
 * comes from the slot it copies). Unselected chains get no level.
 */
export function assignProgram(
  results: PlacementResults,
  catalog: Catalog,
  types: readonly ExerciseType[] = ALL_TYPES,
  /**
   * The picks (choose individual exercises plan, decision 2): a picked type's
   * chain gets a level only from its placement test, when taken.
   */
  picks: readonly string[] = [],
): Assignment {
  const level = programLevelFor(results)
  const program = catalog.programs.find((p) => p.level === level)
  if (!program) throw new Error(`No program for level ${level}`)

  const picked = pickedTypes(picks, catalog)
  const chainLevels: ChainLevel[] = []
  for (const slot of programSlots(program.slug, types, catalog)) {
    if (chainLevels.some((c) => c.chain === slot.chain)) continue
    const fromRule = placementLevel(slot.chain, results, catalog.placementRules)
    const type = typeOfSlot(slot)
    if (type !== null && picked.includes(type)) {
      if (fromRule !== null) chainLevels.push({ chain: slot.chain, level: fromRule })
      continue
    }
    chainLevels.push({ chain: slot.chain, level: fromRule ?? slot.defaultLevel })
  }
  return { programSlug: program.slug, chainLevels }
}

/** A saved placement test, onboarding or retest, as far as these rules need it. */
export interface PlacementRecord extends PlacementResults {
  takenAt: string
  /** Set on a retest: the program it left the user on. */
  retest?: { toProgramSlug: string }
  /** A test for a type added later (exercise types spec AC17): never an onboarding test. */
  addedType?: true
}

/** The program a test put the user on: a retest's outcome, else the onboarding assignment. */
function programOf(test: PlacementRecord, catalog: Catalog): string {
  return test.retest ? test.retest.toProgramSlug : assignProgram(test, catalog).programSlug
}

/**
 * The placement test that counts as current: the newest one that put the user
 * on `programSlug`, else the newest overall. After a sync merge a newer test
 * from another device may belong to another program (auth plan, decided
 * 2026-12-06). With one device's data this is always the newest test.
 */
export function currentPlacement<T extends PlacementRecord>(
  tests: readonly T[],
  programSlug: string,
  catalog: Catalog,
): T | null {
  // A test for an added type set one chain only; it never decides the program.
  const newestFirst = tests.filter((t) => !t.addedType).toSorted((a, b) => b.takenAt.localeCompare(a.takenAt))
  return newestFirst.find((t) => programOf(t, catalog) === programSlug) ?? newestFirst[0] ?? null
}

/**
 * The onboarding test the "New" tag compares with (history spec AC5): the
 * earliest onboarding test assigned to `programSlug`, else the earliest test.
 * Retests and tests for added types never count. After a merge the earliest test may be another
 * device's, for another program (auth spec open question 2).
 */
export function firstPlacementFor<T extends PlacementRecord>(
  tests: readonly T[],
  programSlug: string,
  catalog: Catalog,
): T | null {
  const oldestFirst = tests.filter((t) => !t.addedType).toSorted((a, b) => a.takenAt.localeCompare(b.takenAt))
  return (
    oldestFirst.find((t) => !t.retest && assignProgram(t, catalog).programSlug === programSlug) ??
    oldestFirst[0] ??
    null
  )
}
