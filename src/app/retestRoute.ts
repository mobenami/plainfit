import { redirect, type ActionFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router'
import { catalog } from '../data/catalog'
import { getSavedProgram } from '../data/onboardingRepository'
import { getLatestRetest, RetestBlockedError, saveRetest, type LatestRetest } from '../data/retestRepository'
import { getActiveSession } from '../data/workoutRepository'
import { dayExercises, type DayPlan } from '../domain/program'
import type { PlankActionData } from './loaders'
import { parsePlacementForm } from './parsePlacementForm'

export interface RetestData {
  /** A workout is in progress, so the retest can't start (retest spec AC6). */
  blocked: boolean
}

/** `/retest` and its steps: only with a program (AC18); `blocked` for the intro. */
export async function retestLoader(): Promise<RetestData | Response> {
  if (!(await getSavedProgram())) return redirect('/onboarding')
  return { blocked: (await getActiveSession()) !== null }
}

/** The three steps redirect to the intro while a workout is in progress (AC6). */
export async function retestStepLoader(): Promise<Response | null> {
  return (await getActiveSession()) ? redirect('/retest') : null
}

/** "See my results": saves the retest and opens its result (AC5, AC6). */
export async function retestAction({ request }: ActionFunctionArgs): Promise<PlankActionData | Response> {
  const results = parsePlacementForm(await request.formData())
  if (!results) return { error: 'save-failed' }
  try {
    await saveRetest({ results, now: new Date() })
  } catch (error) {
    // Nothing was saved: the transaction rolled back. The plank step keeps its
    // values and shows why, with a retry.
    if (error instanceof RetestBlockedError) return { error: 'blocked' }
    return { error: 'save-failed' }
  }
  return redirect('/retest/result')
}

/**
 * After a failed save, don't rerun the plank step's loader: in the two-tab case
 * a workout is now active, and its redirect would hide the AC6 alert. Nothing
 * changed, so there is nothing to reload.
 */
export function retestPlankShouldRevalidate({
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
}

/** `/retest/result`: the most recent retest; none → home (AC15, AC18). */
export async function retestResultLoader(): Promise<RetestResultData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  const retest = await getLatestRetest()
  if (!retest) return redirect('/')
  return { retest, days: dayExercises(saved.program.slug, saved.chainLevels, catalog) }
}
