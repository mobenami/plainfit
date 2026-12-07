import type { Program } from './catalog/types'
import { catalog } from './catalog'
import { db as defaultDb, type PlainFitDb } from './db'
import { currentPlacement, type Assignment, type ChainLevel, type PlacementResults } from '../domain/placement'

export interface SavedProgram {
  program: Program
  placementResult: PlacementResults
  chainLevels: ChainLevel[]
  nextDayCode: string
  /** When the program was assigned: week 1 of its program weeks. */
  startedAt: string
}

/**
 * Saves a finished placement test and its assignment in one transaction:
 * the placement result, the assigned program (replacing any earlier one) and
 * one level per chain of that program. Either all of it is written or none.
 */
export async function saveOnboarding(
  input: { results: PlacementResults; assignment: Assignment; now: Date },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  const at = input.now.toISOString()
  await database.transaction(
    'rw',
    [database.placementResults, database.userPrograms, database.userChainLevels],
    async () => {
      await database.placementResults.add({
        id: crypto.randomUUID(),
        ...input.results,
        takenAt: at,
      })
      await database.userPrograms.clear()
      await database.userPrograms.add({
        id: crypto.randomUUID(),
        programSlug: input.assignment.programSlug,
        startedAt: at,
        nextDayCode: 'A',
      })
      await database.userChainLevels.clear()
      await database.userChainLevels.bulkAdd(
        input.assignment.chainLevels.map((c) => ({ ...c, updatedAt: at })),
      )
    },
  )
}

/** The saved program with its latest placement result, or null on a fresh install. */
export async function getSavedProgram(
  database: PlainFitDb = defaultDb,
): Promise<SavedProgram | null> {
  return database.transaction(
    'r',
    [database.placementResults, database.userPrograms, database.userChainLevels],
    async () => {
      const userProgram = await database.userPrograms.toCollection().first()
      if (!userProgram) return null
      // After a sync merge the newest test may be another device's, for another program.
      const latest = currentPlacement(
        await database.placementResults.toArray(),
        userProgram.programSlug,
        catalog,
      )
      if (!latest) throw new Error('Saved program has no placement result')
      const program = catalog.programs.find((p) => p.slug === userProgram.programSlug)
      if (!program) throw new Error(`Saved program ${userProgram.programSlug} is not in the catalog`)
      const levels = await database.userChainLevels.toArray()
      return {
        program,
        placementResult: {
          pushUpsMax: latest.pushUpsMax,
          squats60s: latest.squats60s,
          plankSec: latest.plankSec,
        },
        chainLevels: levels.map(({ chain, level }) => ({ chain, level })),
        nextDayCode: userProgram.nextDayCode,
        startedAt: userProgram.startedAt,
      }
    },
  )
}
