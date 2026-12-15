// The placement retest: what new results change, and when home prompts for one.
// Rules: specs/features/20261203-1627-placement-retest.md (AC1, AC7-AC11).

import type { Catalog, ProgramLevel } from '../data/catalog/types'
import { ALL_TYPES, automaticTypes, programChains, typeOfExercise, type ExerciseType } from './exerciseTypes'
import {
  assignProgram,
  placementLevel,
  programLevelFor,
  type ChainLevel,
  type PlacementRecord,
  type PlacementResults,
} from './placement'
import { programWeek } from './progression'

const PROGRAM_RANK: Record<ProgramLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 }
const RETEST_EVERY_WEEKS = 5

export interface RaisedChain {
  chain: string
  fromLevel: number
  toLevel: number
}

export interface RetestOutcome {
  programSlug: string
  programChanged: boolean
  /** Every chain whose level the retest sets: written with the retest's time. */
  levels: ChainLevel[]
  /** Chains that had a level and went up, in the new program's slot order (AC13). */
  raised: RaisedChain[]
}

/**
 * AC7-AC9 (exercise types spec AC23: tests taken and selected chains only).
 * The program moves only up. Without a move, push, squat and plank
 * take the higher of their level and the new placement level. With a move,
 * every chain of the new program takes the higher of its level and its
 * starting level there. Levels never drop.
 */
export function applyRetest(input: {
  results: PlacementResults
  programSlug: string
  levels: ChainLevel[]
  catalog: Catalog
  /** The types the workouts use (`workoutTypes`). */
  types?: readonly ExerciseType[]
  /**
   * The picks (choose individual exercises plan, decision 11): a picked type's
   * chain is never set or raised by a retest.
   */
  picks?: readonly string[]
}): RetestOutcome {
  const { results, catalog } = input
  const types = input.types ?? ALL_TYPES
  const automatic = automaticTypes(types, input.picks ?? [], catalog)
  const current = catalog.programs.find((p) => p.slug === input.programSlug)
  if (!current) throw new Error(`Program ${input.programSlug} is not in the catalog`)
  const levelOf = (chain: string) => input.levels.find((l) => l.chain === chain)?.level

  const assigned = programLevelFor(results)
  const programChanged = PROGRAM_RANK[assigned] > PROGRAM_RANK[current.level]

  // Only Automatic types' chains (decision 11).
  const isAutomatic = (chain: string) => automatic.includes(typeOfExercise({ chain }))
  const candidates: ChainLevel[] = (
    programChanged
      ? assignProgram(results, catalog, types).chainLevels
      : programChains(current.slug, types, catalog).flatMap((chain) => {
          const level = placementLevel(chain, results, catalog.placementRules)
          return level === null ? [] : [{ chain, level }]
        })
  ).filter((c) => isAutomatic(c.chain))
  const programSlug = programChanged ? assignProgram(results, catalog, types).programSlug : current.slug

  const levels: ChainLevel[] = []
  const raised: RaisedChain[] = []
  for (const candidate of candidates) {
    const before = levelOf(candidate.chain)
    const level = Math.max(before ?? candidate.level, candidate.level)
    if (before !== undefined && level > before) {
      raised.push({ chain: candidate.chain, fromLevel: before, toLevel: level })
    }
    // Same program: only raised chains change. A program change sets every chain.
    if (programChanged || (before !== undefined && level > before)) {
      levels.push({ chain: candidate.chain, level })
    }
  }
  const order = programChains(programSlug, types, catalog)
  raised.sort((a, b) => order.indexOf(a.chain) - order.indexOf(b.chain))
  return { programSlug, programChanged, levels, raised }
}

/**
 * AC1. Due from the first day of week 5, 10, 15... until the user retests or
 * taps "Not now" in or after that week. `lastActedAt` is the later of the
 * latest retest and the latest "Not now", or null for neither.
 */
export function retestDue(input: { startedAt: Date; lastActedAt: Date | null; now: Date }): boolean {
  const week = programWeek(input.startedAt, input.now)
  const mark = Math.floor(week / RETEST_EVERY_WEEKS) * RETEST_EVERY_WEEKS
  if (mark < RETEST_EVERY_WEEKS) return false
  if (input.lastActedAt === null) return true
  return programWeek(input.startedAt, input.lastActedAt) < mark
}

/**
 * Exercise types spec AC25: each test's latest result among `rows` (the tests
 * before a retest), or null if that test was never taken. Tests for added
 * types count.
 */
export function latestResults(rows: readonly PlacementRecord[]): PlacementResults {
  const newestFirst = rows.toSorted((a, b) => b.takenAt.localeCompare(a.takenAt))
  const latest = (field: keyof PlacementResults) => newestFirst.find((r) => r[field] !== null)?.[field] ?? null
  return { pushUpsMax: latest('pushUpsMax'), squats60s: latest('squats60s'), plankSec: latest('plankSec') }
}
