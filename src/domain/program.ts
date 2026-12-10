// A program's days with the exercise each slot resolves to at the user's chain levels.

import type { Catalog, Equipment, Exercise } from '../data/catalog/types'
import { shownExercise } from './equipment'
import { adaptedDaySlots, type ExerciseType } from './exerciseTypes'
import type { ChainLevel } from './placement'
import type { TextFormats } from './textFormats'

export interface DayPlan {
  dayCode: string
  /** "Workout A: Push, legs and hips". Use this, not the bare catalog name. */
  label: string
  exercises: Exercise[]
}

/**
 * The label of a stored workout's day, e.g. "Workout A: Push, legs and hips".
 * Pass the catalog localized to the screen's language.
 */
export function dayLabel(programSlug: string, dayCode: string, catalog: Catalog, formats: TextFormats): string {
  const day = catalog.programDays.find((d) => d.programSlug === programSlug && d.dayCode === dayCode)
  if (!day) throw new Error(`Day ${dayCode} missing for ${programSlug}`)
  return formats.workoutLabel(day.dayCode, day.name)
}

/**
 * Each day's exercises in workout order, for the days as adapted to `types`
 * (exercise types spec AC9, AC13), at the level each chain shows with the
 * user's `equipment` (pull-up bar spec AC12).
 */
export function dayExercises(
  programSlug: string,
  chainLevels: ChainLevel[],
  catalog: Catalog,
  formats: TextFormats,
  types: readonly ExerciseType[],
  equipment: readonly Equipment[],
): DayPlan[] {
  const days = catalog.programDays
    .filter((d) => d.programSlug === programSlug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode))
  return days.map((day) => {
    const exercises = adaptedDaySlots(programSlug, day.dayCode, types, catalog).map((slot) => {
      const level = chainLevels.find((c) => c.chain === slot.chain)?.level ?? slot.defaultLevel
      return shownExercise(catalog, slot.chain, level, equipment)
    })
    return { dayCode: day.dayCode, label: formats.workoutLabel(day.dayCode, day.name), exercises }
  })
}
