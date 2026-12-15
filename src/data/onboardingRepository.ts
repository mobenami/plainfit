import type { Program } from './catalog/types'
import { catalog } from './catalog'
import { db as defaultDb, SELECTION_ROW_KEY, type ExerciseTestResultRow, type PlainFitDb } from './db'
import { equipmentIn, nextEquipmentSetting, picksIn, selectionIn } from './exerciseTypesRepository'
import type { Equipment } from './catalog/types'
import {
  ALL_TYPES,
  isAllTypes,
  isValidWorkoutSelection,
  normalizePicks,
  normalizeSelection,
  selectionSteps,
  type ExerciseType,
} from '../domain/exerciseTypes'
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
  /** The picked exercises; none without a saved selection (choose individual exercises spec). */
  picks: string[]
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
    /** The picked exercises (choose individual exercises spec AC7). */
    picks?: string[]
    /** Each exercise test's result, by exercise slug (AC8). */
    exerciseResults?: Record<string, number>
  },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  const at = input.now.toISOString()
  const types = normalizeSelection(input.types ?? ALL_TYPES)
  const picks = normalizePicks(input.picks ?? [], types, catalog)
  // Plan decision 5, 9: only the available items count.
  if (!isValidWorkoutSelection({ types, picks }, input.equipment ?? [], catalog)) {
    throw new Error('Not a valid selection')
  }
  // Exactly one result per exercise test the selection needs (AC8): the
  // same check as saveExerciseTypes, so no caller can store a stray result.
  const exerciseResults = input.exerciseResults ?? {}
  const { exerciseTests } = selectionSteps({
    selection: { types, picks },
    equipment: input.equipment ?? [],
    levels: [],
    takenSteps: [],
    testedExercises: [],
    catalog,
  })
  const resultSlugs = Object.keys(exerciseResults)
  if (resultSlugs.length !== exerciseTests.length || exerciseTests.some((slug) => !(slug in exerciseResults))) {
    throw new Error('Exercise test results do not match the selection')
  }
  await database.transaction(
    'rw',
    [
      database.placementResults,
      database.userPrograms,
      database.userChainLevels,
      database.userExerciseTypes,
      database.exerciseTestResults,
    ],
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
      if (!isAllTypes(types) || existing || equipment.length > 0 || picks.length > 0) {
        const setting = nextEquipmentSetting(await equipmentIn(database), equipment, at)
        await database.userExerciseTypes.put({ key: SELECTION_ROW_KEY, types, ...setting, picks })
      }
      for (const [exerciseSlug, result] of Object.entries(exerciseResults)) {
        await database.exerciseTestResults.add({ id: crypto.randomUUID(), exerciseSlug, result, takenAt: at })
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
        picks: await picksIn(database),
      }
    },
  )
}

/**
 * The exercise tests taken with the current placement test (same time), for
 * the result screen (choose individual exercises spec AC11), in screen order.
 */
export async function getOnboardingExerciseTests(database: PlainFitDb = defaultDb): Promise<ExerciseTestResultRow[]> {
  return database.transaction(
    'r',
    [database.placementResults, database.userPrograms, database.exerciseTestResults],
    async () => {
      const userProgram = await database.userPrograms.toCollection().first()
      if (!userProgram) return []
      const latest = currentPlacement(await database.placementResults.toArray(), userProgram.programSlug, catalog)
      if (!latest) return []
      const rows = await database.exerciseTestResults.where('takenAt').equals(latest.takenAt).toArray()
      const order = normalizePicks(
        rows.map((r) => r.exerciseSlug),
        ALL_TYPES,
        catalog,
      )
      return rows.toSorted((a, b) => order.indexOf(a.exerciseSlug) - order.indexOf(b.exerciseSlug))
    },
  )
}
