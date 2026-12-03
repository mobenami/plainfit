import { redirect, type ActionFunctionArgs } from 'react-router'
import { catalog } from '../data/catalog'
import { getSavedProgram, saveOnboarding, type SavedProgram } from '../data/onboardingRepository'
import { assignProgram } from '../domain/placement'
import { dayExercises, workoutLabel, type DayPlan } from '../domain/program'
import { parsePlacementForm } from './parsePlacementForm'

export interface HomeData {
  programName: string
  /** "Workout A: Push, legs and hips" */
  nextWorkout: string
}

export async function homeLoader(): Promise<HomeData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  const day = catalog.programDays.find(
    (d) => d.programSlug === saved.program.slug && d.dayCode === saved.nextDayCode,
  )
  if (!day) throw new Error(`Day ${saved.nextDayCode} missing for ${saved.program.slug}`)
  return { programName: saved.program.name, nextWorkout: workoutLabel(day.dayCode, day.name) }
}

/** Onboarding steps are only for users without a saved program. */
export async function requireNoProgramLoader(): Promise<Response | null> {
  const saved = await getSavedProgram()
  return saved ? redirect('/') : null
}

export interface ResultData {
  saved: SavedProgram
  days: DayPlan[]
}

export async function resultLoader(): Promise<ResultData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  return { saved, days: dayExercises(saved.program.slug, saved.chainLevels, catalog) }
}

export interface PlankActionData {
  error: 'save-failed'
}

export async function plankAction({
  request,
}: ActionFunctionArgs): Promise<PlankActionData | Response> {
  const results = parsePlacementForm(await request.formData())
  if (!results) return { error: 'save-failed' }
  try {
    const assignment = assignProgram(results, catalog)
    await saveOnboarding({ results, assignment, now: new Date() })
  } catch {
    // Assignment or the write failed (storage full, blocked, evicted). Nothing
    // was saved, as the transaction rolled back; the screen shows the save
    // error and a retry.
    return { error: 'save-failed' }
  }
  return redirect('/onboarding/result')
}
