import type { Program } from './catalog/types'
import { catalog } from './catalog'
import { db as defaultDb, SELECTION_ROW_KEY, type PlainFitDb } from './db'
import { equipmentIn, nextEquipmentSetting, selectionIn } from './exerciseTypesRepository'
import type { Equipment } from './catalog/types'
import { ALL_TYPES, isAllTypes, normalizeSelection, type ExerciseType } from '../domain/exerciseTypes'
import { currentPlacement, type Assignment, type ChainLevel, type PlacementResults } from '../domain/placement'

export interface SavedProgram {
  program: Program
  placementResult: PlacementResults
  chainLevels: ChainLevel[]
  nextDayCode: string
  /** When the program was assigned: week 1 of its program weeks. */
  startedAt: string
  /** The selected exercise types; all ten without a saved selection (exercise types spec AC28). */
  exerciseTypes: ExerciseType[]
  /** The equipment the user has; none without a saved selection (pull-up bar spec AC6). */
  equipment: Equipment[]
}

/**
 * Saves a finished placement test and its assignment in one transaction:
 * the placement result, the assigned program (replacing any earlier one), one
 * level per chain of that program and the selection. Either all of it is
 * written or none. All types writes no selection row, unless one exists:
 * then it is replaced with all types, never deleted (exercise types plan,
 * decision 1). Equipment rides on the same row: any equipment writes it
 * (pull-up bar spec AC6).
 */
export async function saveOnboarding(
  input: {
    results: PlacementResults
    assignment: Assignment
    now: Date
    types?: ExerciseType[]
    equipment?: Equipment[]
  },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  const at = input.now.toISOString()
  const types = normalizeSelection(input.types ?? ALL_TYPES)
  await database.transaction(
    'rw',
    [database.placementResults, database.userPrograms, database.userChainLevels, database.userExerciseTypes],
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
      const existing = await database.userExerciseTypes.get(SELECTION_ROW_KEY)
      const equipment = input.equipment ?? []
      if (!isAllTypes(types) || existing || equipment.length > 0) {
        const setting = nextEquipmentSetting(await equipmentIn(database), equipment, at)
        await database.userExerciseTypes.put({ key: SELECTION_ROW_KEY, types, ...setting })
      }
    },
  )
}

/** The saved program with its latest placement result, or null on a fresh install. */
export async function getSavedProgram(
  database: PlainFitDb = defaultDb,
): Promise<SavedProgram | null> {
  return database.transaction(
    'r',
    [database.placementResults, database.userPrograms, database.userChainLevels, database.userExerciseTypes],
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
        exerciseTypes: await selectionIn(database),
        equipment: (await equipmentIn(database)).equipment,
      }
    },
  )
}
