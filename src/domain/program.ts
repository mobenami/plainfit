// A program's days with the exercise each slot resolves to at the user's chain levels.

import type { Catalog, Exercise } from '../data/catalog/types'
import type { ChainLevel } from './placement'

export interface DayPlan {
  dayCode: string
  /** "Workout A: Push, legs and hips". Use this, not the bare catalog name. */
  label: string
  exercises: Exercise[]
}

/** The label shown for a workout day: "Workout <code>: <name>". */
export function workoutLabel(dayCode: string, dayName: string): string {
  return `Workout ${dayCode}: ${dayName}`
}

/** The label of a stored workout's day, e.g. "Workout A: Push, legs and hips". */
export function dayLabel(programSlug: string, dayCode: string, catalog: Catalog): string {
  const day = catalog.programDays.find((d) => d.programSlug === programSlug && d.dayCode === dayCode)
  if (!day) throw new Error(`Day ${dayCode} missing for ${programSlug}`)
  return workoutLabel(day.dayCode, day.name)
}

export function dayExercises(
  programSlug: string,
  chainLevels: ChainLevel[],
  catalog: Catalog,
): DayPlan[] {
  const days = catalog.programDays
    .filter((d) => d.programSlug === programSlug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode))
  return days.map((day) => {
    const exercises = catalog.programSlots
      .filter((s) => s.programSlug === programSlug && s.dayCode === day.dayCode)
      .toSorted((a, b) => a.position - b.position)
      .map((slot) => {
        const level = chainLevels.find((c) => c.chain === slot.chain)?.level ?? slot.defaultLevel
        const exercise = catalog.exercises.find((e) => e.chain === slot.chain && e.level === level)
        if (!exercise) throw new Error(`No exercise for chain ${slot.chain} at level ${level}`)
        return exercise
      })
    return { dayCode: day.dayCode, label: workoutLabel(day.dayCode, day.name), exercises }
  })
}
