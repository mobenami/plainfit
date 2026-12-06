// The placement retest: what new results change, and when home prompts for one.
// Rules: specs/features/20261203-1627-placement-retest.md (AC1, AC7-AC11).

import type { Catalog, ProgramLevel } from '../data/catalog/types'
import { assignProgram, placementLevel, programLevelFor, type ChainLevel, type PlacementResults } from './placement'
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

/** A program's chains in slot order: Workout A's slots, then Workout B's. */
function programChains(programSlug: string, catalog: Catalog): string[] {
  const chains: string[] = []
  const slots = catalog.programSlots
    .filter((s) => s.programSlug === programSlug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode) || a.position - b.position)
  for (const slot of slots) if (!chains.includes(slot.chain)) chains.push(slot.chain)
  return chains
}

/**
 * AC7-AC9. The program moves only up. Without a move, push, squat and plank
 * take the higher of their level and the new placement level. With a move,
 * every chain of the new program takes the higher of its level and its
 * starting level there. Levels never drop.
 */
export function applyRetest(input: {
  results: PlacementResults
  programSlug: string
  levels: ChainLevel[]
  catalog: Catalog
}): RetestOutcome {
  const { results, catalog } = input
  const current = catalog.programs.find((p) => p.slug === input.programSlug)
  if (!current) throw new Error(`Program ${input.programSlug} is not in the catalog`)
  const levelOf = (chain: string) => input.levels.find((l) => l.chain === chain)?.level

  const assigned = programLevelFor(results)
  const programChanged = PROGRAM_RANK[assigned] > PROGRAM_RANK[current.level]

  const candidates: ChainLevel[] = programChanged
    ? assignProgram(results, catalog).chainLevels
    : programChains(current.slug, catalog).flatMap((chain) => {
        const level = placementLevel(chain, results, catalog.placementRules)
        return level === null ? [] : [{ chain, level }]
      })
  const programSlug = programChanged ? assignProgram(results, catalog).programSlug : current.slug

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
  const order = programChains(programSlug, catalog)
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
