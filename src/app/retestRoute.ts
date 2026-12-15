import { redirect, type ActionFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router'
import { displayText } from '../i18n/display'
import { getSavedProgram } from '../data/onboardingRepository'
import { getLatestRetest, RetestBlockedError, saveRetest, type LatestRetest } from '../data/retestRepository'
import { getActiveSession } from '../data/workoutRepository'
import { retestTests, type ExerciseType, type PlacementStep } from '../domain/exerciseTypes'
import type { DayPlan } from '../domain/program'
import { catalog } from '../data/catalog'
import { nextWorkoutMinutes, savedDays } from './savedDays'
import type { Equipment } from '../data/catalog/types'
import type { PlacementActionData } from './loaders'
import { parsePlacementForm } from './parsePlacementForm'

export interface RetestData {
  /** A workout is in progress, so the retest can't start (retest spec AC6). */
  blocked: boolean
  /** The selected tested types' tests, in order (exercise types spec AC23). */
  tests: PlacementStep[]
  types: ExerciseType[]
  equipment: Equipment[]
  /** The saved picks; the forms send them, the retest ignores them. */
  picks: string[]
  /** "push-ups and a plank hold" (exercise types spec AC24). */
  testsText: string
}

/**
 * `/retest` and its steps: only with a program (AC18) and at least one tested
 * type selected (exercise types spec AC26); `blocked` for the intro.
 */
export async function retestLoader(): Promise<RetestData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  const tests = retestTests({ types: saved.exerciseTypes, picks: saved.picks }, catalog)
  if (tests.length === 0) return redirect('/')
  return {
    blocked: (await getActiveSession()) !== null,
    tests,
    types: saved.exerciseTypes,
    equipment: saved.equipment,
    picks: saved.picks,
    testsText: displayText().formats.testList(tests),
  }
}

/** The steps redirect to the intro while a workout is in progress (AC6). */
export async function retestStepLoader(): Promise<Response | null> {
  return (await getActiveSession()) ? redirect('/retest') : null
}

/** "See my results", from whichever step is last: saves the retest and opens its result (AC5, AC6). */
export async function retestAction({ request }: ActionFunctionArgs): Promise<PlacementActionData | Response> {
  const form = parsePlacementForm(await request.formData())
  if (!form) return { error: 'save-failed' }
  try {
    await saveRetest({ results: form.results, now: new Date() })
  } catch (error) {
    // Nothing was saved: the transaction rolled back. The plank step keeps its
    // values and shows why, with a retry.
    if (error instanceof RetestBlockedError) return { error: 'blocked' }
    return { error: 'save-failed' }
  }
  return redirect('/retest/result')
}

/**
 * After a failed save, don't rerun the submitting step's loader: in the
 * two-tab case a workout is now active, and its redirect would hide the AC6
 * alert. Nothing changed, so there is nothing to reload. Any step can submit
 * (exercise types plan, decision 7).
 */
export function retestStepShouldRevalidate({
  actionResult,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs): boolean {
  const failed =
    typeof actionResult === 'object' && actionResult !== null && 'error' in actionResult
  return failed ? false : defaultShouldRevalidate
}

export interface RetestResultData {
  retest: LatestRetest
  /** The current program's days at the current levels (AC14). */
  days: DayPlan[]
  /** "about <n> min" for the next workout (choose individual exercises spec AC15). */
  minutes: number
}

/** `/retest/result`: the most recent retest; none → home (AC15, AC18). */
export async function retestResultLoader(): Promise<RetestResultData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  const retest = await getLatestRetest()
  if (!retest) return redirect('/')
  const { catalog: shown, formats } = displayText()
  const days = savedDays(saved, shown, formats)
  return { retest, days, minutes: nextWorkoutMinutes(saved, days) }
}
