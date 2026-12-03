// Program assignment and starting levels from the placement test.
// Rules: SPEC.md "User flow" step 2 and the header of supabase/seed.sql.

import type { Catalog, PlacementRule, PlacementTest, ProgramLevel } from '../data/catalog/types'

export interface PlacementResults {
  pushUpsMax: number
  squats60s: number
  plankSec: number
}

export interface ChainLevel {
  chain: string
  level: number
}

export interface Assignment {
  programSlug: string
  chainLevels: ChainLevel[]
}

export function programLevelFor(r: PlacementResults): ProgramLevel {
  if (r.pushUpsMax < 6 || r.squats60s < 20 || r.plankSec < 30) return 'beginner'
  if (r.pushUpsMax >= 25 && r.squats60s >= 45 && r.plankSec >= 90) return 'advanced'
  return 'intermediate'
}

const RESULT_FOR_TEST: Record<PlacementTest, keyof PlacementResults> = {
  push_ups_max: 'pushUpsMax',
  squats_60s: 'squats60s',
  plank_sec: 'plankSec',
}

/** The rule's start level for this chain and result, or null if no rule covers the chain. */
export function placementLevel(
  chain: string,
  results: PlacementResults,
  rules: PlacementRule[],
): number | null {
  const chainRules = rules.filter((rule) => rule.chain === chain)
  if (chainRules.length === 0) return null
  const match = chainRules.find((rule) => {
    const value = results[RESULT_FOR_TEST[rule.test]]
    return value >= rule.minResult && (rule.maxResult === null || value <= rule.maxResult)
  })
  if (!match) throw new Error(`No placement rule for chain ${chain} matches the results`)
  return match.startLevel
}

export function assignProgram(results: PlacementResults, catalog: Catalog): Assignment {
  const level = programLevelFor(results)
  const program = catalog.programs.find((p) => p.level === level)
  if (!program) throw new Error(`No program for level ${level}`)

  const chainLevels: ChainLevel[] = []
  const slots = catalog.programSlots
    .filter((s) => s.programSlug === program.slug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode) || a.position - b.position)
  for (const slot of slots) {
    if (chainLevels.some((c) => c.chain === slot.chain)) continue
    const fromRule = placementLevel(slot.chain, results, catalog.placementRules)
    chainLevels.push({ chain: slot.chain, level: fromRule ?? slot.defaultLevel })
  }
  return { programSlug: program.slug, chainLevels }
}
