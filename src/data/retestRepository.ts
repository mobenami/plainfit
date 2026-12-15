// The placement retest on this device: save one, read the latest, and the
// 5-week prompt's state. Rules live in src/domain/retest.ts.

import { catalog } from './catalog'
import type { Program } from './catalog/types'
import { db as defaultDb, type PlacementResultRow, type PlainFitDb, type RetestRecord } from './db'
import { equipmentIn, fullSelectionIn, RESULT_FOR_STEP, StaleSelectionError } from './exerciseTypesRepository'
import { ALL_STEPS, retestTests, workoutTypes } from '../domain/exerciseTypes'
import type { PlacementResults } from '../domain/placement'
import { applyRetest, latestResults, retestDue } from '../domain/retest'

/** A workout is in progress, so the retest wasn't saved (retest spec AC6). */
export class RetestBlockedError extends Error {
  constructor() {
    super('A workout is in progress')
    this.name = 'RetestBlockedError'
  }
}

function resultsOf(row: PlacementResultRow): PlacementResults {
  return { pushUpsMax: row.pushUpsMax, squats60s: row.squats60s, plankSec: row.plankSec }
}

/**
 * Saves a retest and applies it (AC5, AC7-AC12), all or nothing: the new
 * placement row with what changed, the program (if it moves up, with a new
 * week 1 and Workout A next) and the chain levels the retest set.
 */
export async function saveRetest(
  input: { results: PlacementResults; now: Date },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  const at = input.now.toISOString()
  await database.transaction(
    'rw',
    [
      database.workoutSessions,
      database.placementResults,
      database.userPrograms,
      database.userChainLevels,
      database.userExerciseTypes,
    ],
    async () => {
      if ((await database.workoutSessions.where('status').equals('active').count()) > 0) {
        throw new RetestBlockedError()
      }
      const program = await database.userPrograms.toCollection().first()
      if (!program) throw new Error('No program to retest')
      const placements = await database.placementResults.toArray()
      if (placements.length === 0) throw new Error('Saved program has no placement result')
      const levels = await database.userChainLevels.toArray()
      // Exactly the selection's tests (exercise types spec AC23; choose
      // individual exercises spec AC23). A form from before a selection
      // change (another tab, or a sync) is refused.
      const selection = await fullSelectionIn(database)
      const { equipment } = await equipmentIn(database)
      const tests = retestTests(selection, catalog)
      if (tests.length === 0) throw new StaleSelectionError()
      for (const step of ALL_STEPS) {
        if ((input.results[RESULT_FOR_STEP[step]] !== null) !== tests.includes(step)) throw new StaleSelectionError()
      }

      const outcome = applyRetest({
        results: input.results,
        programSlug: program.programSlug,
        levels: levels.map(({ chain, level }) => ({ chain, level })),
        catalog,
        types: workoutTypes(selection, equipment, catalog),
        picks: selection.picks,
      })
      const retest: RetestRecord = {
        // Each test's latest earlier result (exercise types spec AC25).
        previous: latestResults(placements),
        fromProgramSlug: program.programSlug,
        toProgramSlug: outcome.programSlug,
        raised: outcome.raised,
      }
      await database.placementResults.add({ id: crypto.randomUUID(), ...input.results, takenAt: at, retest })
      if (outcome.programChanged) {
        await database.userPrograms.put({
          id: program.id,
          programSlug: outcome.programSlug,
          startedAt: at,
          nextDayCode: 'A',
        })
      }
      await database.userChainLevels.bulkPut(outcome.levels.map((l) => ({ ...l, updatedAt: at })))
    },
  )
}

export interface LatestRetest {
  results: PlacementResults
  previous: PlacementResults
  fromProgram: Program
  toProgram: Program
  raised: RetestRecord['raised']
}

/** The most recent retest (AC13, AC15), or null before the first one. */
export async function getLatestRetest(database: PlainFitDb = defaultDb): Promise<LatestRetest | null> {
  const rows = await database.placementResults.orderBy('takenAt').reverse().toArray()
  const row = rows.find((r) => r.retest !== undefined)
  if (!row?.retest) return null
  const programBy = (slug: string): Program => {
    const program = catalog.programs.find((p) => p.slug === slug)
    if (!program) throw new Error(`Program ${slug} is not in the catalog`)
    return program
  }
  return {
    results: resultsOf(row),
    previous: row.retest.previous,
    fromProgram: programBy(row.retest.fromProgramSlug),
    toProgram: programBy(row.retest.toProgramSlug),
    raised: row.retest.raised,
  }
}

/** "Not now" on the home prompt (AC1, AC16). */
export async function dismissRetestPrompt(now: Date, database: PlainFitDb = defaultDb): Promise<void> {
  await database.transaction('rw', [database.userPrograms], async () => {
    const program = await database.userPrograms.toCollection().first()
    if (!program) throw new Error('No program')
    await database.userPrograms.put({ ...program, retestDismissedAt: now.toISOString() })
  })
}

/** Whether home should prompt for a retest now (AC1). Ignores a workout in progress. */
export async function getRetestDue(now: Date, database: PlainFitDb = defaultDb): Promise<boolean> {
  return database.transaction('r', [database.userPrograms, database.placementResults], async () => {
    const program = await database.userPrograms.toCollection().first()
    if (!program) return false
    const rows = await database.placementResults.orderBy('takenAt').reverse().toArray()
    const lastRetest = rows.find((r) => r.retest !== undefined)?.takenAt
    const acted = [lastRetest, program.retestDismissedAt].filter((t): t is string => t !== undefined).toSorted()
    const last = acted.at(-1)
    return retestDue({
      startedAt: new Date(program.startedAt),
      lastActedAt: last ? new Date(last) : null,
      now,
    })
  })
}
