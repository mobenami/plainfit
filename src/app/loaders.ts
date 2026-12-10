import { redirect, type ActionFunctionArgs } from 'react-router'
import { catalog } from '../data/catalog'
import { getSavedProgram, saveOnboarding, type SavedProgram } from '../data/onboardingRepository'
import { getHistory } from '../data/historyRepository'
import { getAuthState } from '../sync/auth'
import { dismissRetestPrompt, getRetestDue } from '../data/retestRepository'
import { getHomeStatus, startSession } from '../data/workoutRepository'
import { newVariantSlugs, streak, type Streak } from '../domain/history'
import { testsFor } from '../domain/exerciseTypes'
import { assignProgram } from '../domain/placement'
import { dayExercises, dayLabel, type DayPlan } from '../domain/program'
import { formatSummaryLines, type FormattedLine } from '../domain/workout'
import { displayText } from '../i18n/display'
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
  lastWorkout: { id: string; title: string; lines: FormattedLine[] } | null
  /** Retest spec AC1: show the retest prompt (never while a workout is in progress, never without tests). */
  retestDue: boolean
  /** Exercise types spec AC24: how many tests a retest runs (the prompt's wording). */
  testCount: number
}

/** "Workout A: Push, legs and hips · Dec 1": the link text for an ended workout. */
export function workoutTitle(
  session: { programSlug: string; dayCode: string; endedAt: string | null },
  now: Date,
): string {
  // Safe: callers pass ended sessions only, and every ended session has endedAt.
  const endedAt = new Date(session.endedAt as string)
  const { catalog: shown, formats, t } = displayText()
  return t.history.workoutTitle(
    dayLabel(session.programSlug, session.dayCode, shown, formats),
    formats.workoutDate(endedAt, now),
  )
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
  // Exercise types spec AC24, AC26: the retest runs the selected tested types' tests only.
  const testCount = testsFor(saved.exerciseTypes).length
  const retestDue = testCount > 0 && !status.inProgress && (await getRetestDue(now))
  // The notes describe the next workout's targets; a workout in progress keeps its own.
  let note: HomeData['note'] = null
  if (!status.inProgress) {
    if (status.deload) note = 'deload'
    else if (status.welcomeBack) note = 'welcome-back'
  }

  const counted = history.ended.filter((e) => e.sets.length > 0)
  // Names and labels in the language on screen (Hebrew language support spec AC10).
  const { catalog: shown, formats } = displayText()
  const exercises =
    dayExercises(saved.program.slug, saved.chainLevels, shown, formats, saved.exerciseTypes, saved.equipment).find(
      (d) => d.dayCode === saved.nextDayCode,
    )?.exercises ?? []
  const startingLevels = history.firstPlacement
    ? // With the selection, so an added slot's chain has its starting level (exercise types plan).
      assignProgram(history.firstPlacement, catalog, saved.exerciseTypes).chainLevels
    : []
  const tagged = newVariantSlugs({
    exercises,
    startingLevels,
    loggedSlugs: new Set(history.ended.flatMap((e) => e.sets.map((s) => s.exerciseSlug))),
  })
  const last = history.ended[0]

  return {
    programName: shown.programs.find((p) => p.slug === saved.program.slug)?.name ?? saved.program.name,
    nextWorkout: dayLabel(saved.program.slug, day.dayCode, shown, formats),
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
          lines: formatSummaryLines(last.session.plan, last.sets, shown, formats),
        }
      : null,
    retestDue,
    testCount,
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
  const { catalog: shown, formats } = displayText()
  return { saved, days: dayExercises(saved.program.slug, saved.chainLevels, shown, formats, saved.exerciseTypes, saved.equipment) }
}

export interface PlacementActionData {
  /** `blocked`: a retest refused while a workout is in progress (retest spec AC6). */
  error: 'save-failed' | 'blocked'
}

/**
 * Onboarding's submit, from whichever screen is last (exercise types spec AC4):
 * assigns the program for the tests taken and the selection, and saves both.
 */
export async function onboardingAction({
  request,
}: ActionFunctionArgs): Promise<PlacementActionData | Response> {
  const form = parsePlacementForm(await request.formData())
  // Onboarding runs exactly the selected tested types' tests (AC3).
  if (!form || form.tests.join() !== testsFor(form.types).join()) return { error: 'save-failed' }
  try {
    const assignment = assignProgram(form.results, catalog, form.types)
    await saveOnboarding({
      results: form.results,
      assignment,
      now: new Date(),
      types: form.types,
      equipment: form.equipment,
    })
  } catch {
    // Assignment or the write failed (storage full, blocked, evicted). Nothing
    // was saved, as the transaction rolled back; the screen shows the save
    // error and a retry.
    return { error: 'save-failed' }
  }
  return redirect('/onboarding/result')
}
