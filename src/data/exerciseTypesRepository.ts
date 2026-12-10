// The selected exercise types on this device (exercise types spec AC15-AC21).
// Rules live in src/domain/exerciseTypes.ts.

import { catalog } from './catalog'
import { db as defaultDb, SELECTION_ROW_KEY, type PlainFitDb } from './db'
import {
  ALL_TYPES,
  isValidSelection,
  levelsForSelection,
  normalizeSelection,
  orderSteps,
  testsNeeded,
  type ExerciseType,
  type PlacementStep,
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
  },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  const types = normalizeSelection(input.types)
  if (!isValidSelection(types)) throw new Error('Not a valid selection')
  const at = input.now.toISOString()
  await database.transaction(
    'rw',
    [database.userPrograms, database.userChainLevels, database.placementResults, database.userExerciseTypes],
    async () => {
      const program = await database.userPrograms.toCollection().first()
      if (!program) throw new Error('No program to change')
      const levels = await database.userChainLevels.toArray()
      const needed = testsNeeded(types, levels)
      const given = orderSteps(input.tests)
      if (needed.length !== given.length || needed.some((step, i) => step !== given[i])) {
        throw new StaleSelectionError()
      }
      for (const step of orderSteps(['push-ups', 'squats', 'plank'])) {
        const value = input.results[RESULT_FOR_STEP[step]]
        if ((value !== null) !== needed.includes(step)) throw new StaleSelectionError()
      }

      const added = levelsForSelection({
        programSlug: program.programSlug,
        types,
        levels,
        testLevel: (chain) => placementLevel(chain, input.results, catalog.placementRules),
        catalog,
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
      const setting = nextEquipmentSetting(await equipmentIn(database), input.equipment, at)
      await database.userExerciseTypes.put({ key: SELECTION_ROW_KEY, types, ...setting })
    },
  )
}
