import { redirect, type ActionFunctionArgs } from 'react-router'
import { catalog } from '../data/catalog'
import { getSavedProgram, saveOnboarding, type SavedProgram } from '../data/onboardingRepository'
import { getHistory } from '../data/historyRepository'
import { getAuthState } from '../sync/auth'
import { dismissRetestPrompt, getRetestDue } from '../data/retestRepository'
import { getHomeStatus, startSession } from '../data/workoutRepository'
import { formatWorkoutDate, newVariantSlugs, streak, type Streak } from '../domain/history'
import { assignProgram } from '../domain/placement'
import { dayExercises, dayLabel, workoutLabel, type DayPlan } from '../domain/program'
import { formatSummaryLines } from '../domain/workout'
import { parsePlacementForm } from './parsePlacementForm'

export interface HomeData {
  programName: string
  /** "Workout A: Push, legs and hips" */
  nextWorkout: string
  inProgress: boolean
  /** Spec AC5: at most one note, the deload note first. */
  note: 'deload' | 'welcome-back' | null
  /** History spec AC1-AC3. */
  streak: Streak
  /** The program's workouts per week ("<k> of <d> this week"). */
  perWeek: number
  /** History spec AC4-AC6: the next workout's exercises in slot order. */
  nextExercises: { slug: string; name: string; isNew: boolean }[]
  /** History spec AC8: the most recently ended workout, or null (AC10). */
  lastWorkout: { id: string; title: string; lines: string[] } | null
  /** Retest spec AC1: show the retest prompt (never while a workout is in progress). */
  retestDue: boolean
}

/** "Workout A: Push, legs and hips · Dec 1": the link text for an ended workout. */
export function workoutTitle(
  session: { programSlug: string; dayCode: string; endedAt: string | null },
  now: Date,
): string {
  // Safe: callers pass ended sessions only, and every ended session has endedAt.
  const endedAt = new Date(session.endedAt as string)
  return `${dayLabel(session.programSlug, session.dayCode, catalog)} · ${formatWorkoutDate(endedAt, now)}`
}

export async function homeLoader(): Promise<HomeData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  const day = catalog.programDays.find(
    (d) => d.programSlug === saved.program.slug && d.dayCode === saved.nextDayCode,
  )
  if (!day) throw new Error(`Day ${saved.nextDayCode} missing for ${saved.program.slug}`)
  const now = new Date()
  const status = await getHomeStatus(now)
  const history = await getHistory()
  const retestDue = !status.inProgress && (await getRetestDue(now))
  // The notes describe the next workout's targets; a workout in progress keeps its own.
  let note: HomeData['note'] = null
  if (!status.inProgress) {
    if (status.deload) note = 'deload'
    else if (status.welcomeBack) note = 'welcome-back'
  }

  const counted = history.ended.filter((e) => e.sets.length > 0)
  const exercises =
    dayExercises(saved.program.slug, saved.chainLevels, catalog).find(
      (d) => d.dayCode === saved.nextDayCode,
    )?.exercises ?? []
  const startingLevels = history.firstPlacement
    ? assignProgram(history.firstPlacement, catalog).chainLevels
    : []
  const tagged = newVariantSlugs({
    exercises,
    startingLevels,
    loggedSlugs: new Set(history.ended.flatMap((e) => e.sets.map((s) => s.exerciseSlug))),
  })
  const last = history.ended[0]

  return {
    programName: saved.program.name,
    nextWorkout: workoutLabel(day.dayCode, day.name),
    inProgress: status.inProgress,
    note,
    streak: streak({
      startedAt: new Date(saved.startedAt),
      countedEndedAt: counted.flatMap((e) => (e.session.endedAt ? [new Date(e.session.endedAt)] : [])),
      perWeek: saved.program.daysPerWeek,
      now,
    }),
    perWeek: saved.program.daysPerWeek,
    nextExercises: exercises.map((e) => ({ slug: e.slug, name: e.name, isNew: tagged.has(e.slug) })),
    lastWorkout: last
      ? {
          id: last.session.id,
          title: workoutTitle(last.session, now),
          lines: formatSummaryLines(last.session.plan, last.sets, catalog),
        }
      : null,
    retestDue,
  }
}

export interface HomeActionData {
  /** `dismiss-failed`: "Not now" on the retest prompt wasn't saved (retest spec AC18). */
  error: 'start-failed' | 'dismiss-failed'
}

export const DISMISS_RETEST_INTENT = 'dismiss-retest'

/** "Start workout": starts the next workout and opens the player (spec AC2, AC21a). */
export async function homeAction({ request }: ActionFunctionArgs): Promise<HomeActionData | Response | null> {
  const form = await request.formData()
  if (form.get('intent') === DISMISS_RETEST_INTENT) {
    try {
      await dismissRetestPrompt(new Date())
    } catch {
      // Nothing changed; the prompt stays with the error and "Not now" to retry.
      return { error: 'dismiss-failed' }
    }
    // Home reloads and the prompt is gone (retest spec AC1).
    return null
  }
  try {
    await startSession(new Date())
  } catch {
    // Nothing was written: the transaction rolled back. Home shows the start
    // error and keeps "Start workout" for a retry.
    return { error: 'start-failed' }
  }
  return redirect('/workout')
}

export interface OnboardingData {
  /** Auth spec AC2: the intro offers sign-in to guests only. */
  signedIn: boolean
}

/** Onboarding steps are only for users without a saved program. */
export async function requireNoProgramLoader(): Promise<OnboardingData | Response> {
  const saved = await getSavedProgram()
  if (saved) return redirect('/')
  return { signedIn: getAuthState().status === 'signed-in' }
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
  /** `blocked`: a retest refused while a workout is in progress (retest spec AC6). */
  error: 'save-failed' | 'blocked'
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
