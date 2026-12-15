// The saved program's workouts as screens list them, shared by the home,
// result and retest loaders (choose individual exercises spec AC12, AC15).

import { catalog } from '../data/catalog'
import type { Catalog } from '../data/catalog/types'
import type { SavedProgram } from '../data/onboardingRepository'
import { availablePicks, workoutTypes } from '../domain/exerciseTypes'
import { dayExercises, estimatedMinutes, type DayPlan } from '../domain/program'
import type { TextFormats } from '../domain/textFormats'

/** The saved program's days with the selection and picks (choose individual exercises spec AC12). */
export function savedDays(
  saved: SavedProgram,
  shown: Catalog,
  formats: TextFormats,
): DayPlan[] {
  const selection = { types: saved.exerciseTypes, picks: saved.picks }
  return dayExercises(
    saved.program.slug,
    saved.chainLevels,
    shown,
    formats,
    workoutTypes(selection, saved.equipment, catalog),
    saved.equipment,
    availablePicks(saved.picks, saved.equipment, catalog),
  )
}

/** AC15: the next workout's minutes. */
export function nextWorkoutMinutes(saved: SavedProgram, days: DayPlan[]): number {
  const next = days.find((d) => d.dayCode === saved.nextDayCode)
  if (!next) throw new Error(`Day ${saved.nextDayCode} missing for ${saved.program.slug}`)
  return estimatedMinutes(saved.program, next.dayCode, next.exercises.length, catalog)
}
