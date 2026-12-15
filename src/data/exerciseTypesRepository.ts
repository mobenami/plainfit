// The selected exercise types on this device (exercise types spec AC15-AC21).
// Rules live in src/domain/exerciseTypes.ts.

import { catalog } from './catalog'
import { db as defaultDb, SELECTION_ROW_KEY, type PlainFitDb } from './db'
import {
  ALL_STEPS,
  ALL_TYPES,
  isValidWorkoutSelection,
  levelsForSelection,
  normalizePicks,
  normalizeSelection,
  orderSteps,
  selectionSteps,
  workoutTypes,
  type ExerciseType,
  type PlacementStep,
  type Selection,
} from '../domain/exerciseTypes'
import { placementLevel, type PlacementResults } from '../domain/placement'
import { normalizeEquipment, sameEquipment } from '../domain/equipment'
import type { Equipment } from './catalog/types'

/** The submitted tests no longer match what the selection needs (a stale form; AC18). */
export class StaleSelectionError extends Error {
  constructor() {
    super('The tests submitted are not the ones this selection needs')
    this.name = 'StaleSelectionError'
  }
}

/** The selection, read inside the caller's transaction. No row: all types (AC28). */
export async function selectionIn(database: PlainFitDb): Promise<ExerciseType[]> {
  const row = await database.userExerciseTypes.get(SELECTION_ROW_KEY)
  return row ? normalizeSelection(row.types) : [...ALL_TYPES]
}

/** The user's equipment and when it last changed (pull-up bar spec AC6, AC13). No row or field: none, never. */
export interface EquipmentSetting {
  equipment: Equipment[]
  equipmentChangedAt: string | null
}

/** The equipment setting, read inside the caller's transaction. */
export async function equipmentIn(database: PlainFitDb): Promise<EquipmentSetting> {
  const row = await database.userExerciseTypes.get(SELECTION_ROW_KEY)
  return {
    equipment: normalizeEquipment(row?.equipment ?? []),
    equipmentChangedAt: row?.equipmentChangedAt ?? null,
  }
}

/**
 * The setting to save for `equipment`: the change time moves to `at` only
 * when the equipment actually differs from what is saved (AC13).
 */
export function nextEquipmentSetting(saved: EquipmentSetting, equipment: readonly Equipment[], at: string): EquipmentSetting {
  const next = normalizeEquipment(equipment)
  return {
    equipment: next,
    equipmentChangedAt: sameEquipment(saved.equipment, next) ? saved.equipmentChangedAt : at,
  }
}

/** The picked exercises, read inside the caller's transaction (choose individual exercises spec). */
export async function picksIn(database: PlainFitDb): Promise<string[]> {
  const row = await database.userExerciseTypes.get(SELECTION_ROW_KEY)
  return row ? normalizePicks(row.picks ?? [], normalizeSelection(row.types), catalog) : []
}

/** The whole selection: types and picks. */
export async function fullSelectionIn(database: PlainFitDb): Promise<Selection> {
  return { types: await selectionIn(database), picks: await picksIn(database) }
}

/** Exercises with a saved exercise test (choose individual exercises spec AC7). */
export async function testedExercisesIn(database: PlainFitDb): Promise<string[]> {
  return [...new Set((await database.exerciseTestResults.toArray()).map((r) => r.exerciseSlug))]
}

/** Placement steps taken at least once, in any test (a picked placement exercise's test, AC7). */
export async function takenStepsIn(database: PlainFitDb): Promise<PlacementStep[]> {
  const rows = await database.placementResults.toArray()
  return ALL_STEPS.filter((step) => rows.some((row) => row[RESULT_FOR_STEP[step]] !== null))
}

/** The steps a submitted visit must match exactly (AC7), else nothing is saved. */
export function sameSteps(
  expected: { tests: readonly PlacementStep[]; exerciseTests: readonly string[] },
  given: { tests: readonly PlacementStep[]; exerciseTests: readonly string[] },
): boolean {
  return (
    expected.tests.join() === orderSteps(given.tests).join() &&
    expected.exerciseTests.join() === given.exerciseTests.join()
  )
}

/** What `/exercises` needs to know which steps a selection runs (choose individual exercises spec AC7). */
export async function getSelectionTestState(
  database: PlainFitDb = defaultDb,
): Promise<{ takenSteps: PlacementStep[]; testedExercises: string[] }> {
  return database.transaction('r', [database.placementResults, database.exerciseTestResults], async () => ({
    takenSteps: await takenStepsIn(database),
    testedExercises: await testedExercisesIn(database),
  }))
}

export async function getExerciseTypes(database: PlainFitDb = defaultDb): Promise<ExerciseType[]> {
  return database.transaction('r', [database.userExerciseTypes], () => selectionIn(database))
}

export const RESULT_FOR_STEP: Record<PlacementStep, keyof PlacementResults> = {
  'push-ups': 'pushUpsMax',
  squats: 'squats60s',
  plank: 'plankSec',
}

/**
 * Saves a new selection from `/exercises` (AC16, AC17), all or nothing: the
 * selection, a level for every chain the adapted workouts now use without one
 * (from `results` for a tested chain, else the slot's default level), and the
 * tests taken for newly added types as one placement row marked `addedType`.
 * The program, next workout and existing levels never change (AC16, AC18).
 * The equipment is saved on the same row (pull-up bar spec AC8); a change
 * writes no level row, so it can't undo another device's level change.
 * `tests` must be exactly the tests the selection needs now, else nothing is
 * written (StaleSelectionError).
 */
export async function saveExerciseTypes(
  input: {
    types: ExerciseType[]
    equipment: Equipment[]
    tests: PlacementStep[]
    results: PlacementResults
    now: Date
    /** The picked exercises (choose individual exercises spec AC7). */
    picks?: string[]
    /** The exercise tests run, in order, and their results (AC8). */
    exerciseTests?: string[]
    exerciseResults?: Record<string, number>
  },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  const types = normalizeSelection(input.types)
  const picks = normalizePicks(input.picks ?? [], types, catalog)
  const selection: Selection = { types, picks }
  // Plan decision 5, 9: only the available items count.
  if (!isValidWorkoutSelection(selection, input.equipment, catalog)) throw new Error('Not a valid selection')
  const exerciseTests = input.exerciseTests ?? []
  const exerciseResults = input.exerciseResults ?? {}
  const at = input.now.toISOString()
  await database.transaction(
    'rw',
    [
      database.userPrograms,
      database.userChainLevels,
      database.placementResults,
      database.userExerciseTypes,
      database.exerciseTestResults,
    ],
    async () => {
      const program = await database.userPrograms.toCollection().first()
      if (!program) throw new Error('No program to change')
      const levels = await database.userChainLevels.toArray()
      const expected = selectionSteps({
        selection,
        equipment: input.equipment,
        levels,
        takenSteps: await takenStepsIn(database),
        testedExercises: await testedExercisesIn(database),
        catalog,
      })
      if (!sameSteps(expected, { tests: input.tests, exerciseTests })) throw new StaleSelectionError()
      const needed = expected.tests
      for (const step of ALL_STEPS) {
        const value = input.results[RESULT_FOR_STEP[step]]
        if ((value !== null) !== needed.includes(step)) throw new StaleSelectionError()
      }
      const resultSlugs = Object.keys(exerciseResults)
      if (resultSlugs.length !== exerciseTests.length || exerciseTests.some((slug) => !(slug in exerciseResults))) {
        throw new StaleSelectionError()
      }

      const added = levelsForSelection({
        programSlug: program.programSlug,
        types: workoutTypes(selection, input.equipment, catalog),
        levels,
        testLevel: (chain) => placementLevel(chain, input.results, catalog.placementRules),
        catalog,
        picks,
      })
      if (needed.length > 0) {
        await database.placementResults.add({
          id: crypto.randomUUID(),
          ...input.results,
          takenAt: at,
          addedType: true,
        })
      }
      if (added.length > 0) {
        await database.userChainLevels.bulkAdd(added.map((l) => ({ ...l, updatedAt: at })))
      }
      for (const exerciseSlug of exerciseTests) {
        const result = exerciseResults[exerciseSlug]
        if (result === undefined) throw new StaleSelectionError()
        await database.exerciseTestResults.add({ id: crypto.randomUUID(), exerciseSlug, result, takenAt: at })
      }
      const setting = nextEquipmentSetting(await equipmentIn(database), input.equipment, at)
      await database.userExerciseTypes.put({ key: SELECTION_ROW_KEY, types, ...setting, picks })
    },
  )
}
