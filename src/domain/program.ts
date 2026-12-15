// A program's days with the exercise each slot resolves to at the user's chain levels.

import type { Catalog, Equipment, Exercise, Program } from '../data/catalog/types'
import { shownExercise } from './equipment'
import { adaptedDaySlots, isPickedPosition, pickedExerciseAt, type ExerciseType } from './exerciseTypes'
import type { ChainLevel } from './placement'
import type { TextFormats } from './textFormats'

export interface DayPlan {
  dayCode: string
  /** "Workout A: Push, legs and hips". Use this, not the bare catalog name. */
  label: string
  exercises: Exercise[]
  /** The exercises the user picked (choose individual exercises spec AC12): never "New" by level. */
  pickedSlugs: string[]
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
  /** The available picks; pass `workoutTypes` as `types` with them (choose individual exercises spec AC12). */
  picks: readonly string[] = [],
): DayPlan[] {
  const days = catalog.programDays
    .filter((d) => d.programSlug === programSlug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode))
  return days.map((day) => {
    const slots = adaptedDaySlots(programSlug, day.dayCode, types, catalog, picks)
    const exercises = slots.map((slot) => {
      if (isPickedPosition(slot.position)) return pickedExerciseAt(slot.position, catalog)
      const level = chainLevels.find((c) => c.chain === slot.chain)?.level ?? slot.defaultLevel
      return shownExercise(catalog, slot.chain, level, equipment)
    })
    const pickedSlugs = slots.filter((s) => isPickedPosition(s.position)).map((s) => pickedExerciseAt(s.position, catalog).slug)
    return { dayCode: day.dayCode, label: formats.workoutLabel(day.dayCode, day.name), exercises, pickedSlugs }
  })
}

/**
 * Choose individual exercises spec AC15: the program's minutes scaled by the
 * workout's exercise count over the catalog day's, rounded to the nearest 5,
 * at least 5.
 */
export function estimatedMinutes(program: Program, dayCode: string, exerciseCount: number, catalog: Catalog): number {
  const catalogCount = catalog.programSlots.filter((s) => s.programSlug === program.slug && s.dayCode === dayCode).length
  if (catalogCount === 0) throw new Error(`Day ${dayCode} missing for ${program.slug}`)
  return Math.max(5, Math.round((program.estMinutes * exerciseCount) / catalogCount / 5) * 5)
}
