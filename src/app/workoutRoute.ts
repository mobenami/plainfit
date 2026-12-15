// Loaders and the action for the workout player and its summary.

import { redirect, replace, type ActionFunctionArgs } from 'react-router'
import type { SetRow, WorkoutSessionRow } from '../data/db'
import { getSavedProgram } from '../data/onboardingRepository'
import { getSoundOn, setSoundOn } from '../data/settingsRepository'
import {
  endSession,
  getActiveSession,
  getLatestEndedSession,
  logSet,
  rateAndEnd,
  rateExercise,
  skipAndEnd,
  skipExercise,
  switchToEasier,
  type EndResult,
} from '../data/workoutRepository'
import type { Rating } from '../domain/workout'

export interface WorkoutData {
  session: WorkoutSessionRow
  sets: SetRow[]
  soundOn: boolean
}

/** Spec AC4: no program → onboarding; no workout in progress → home. */
export async function workoutLoader(): Promise<WorkoutData | Response> {
  if (!(await getSavedProgram())) return redirect('/onboarding')
  const active = await getActiveSession()
  if (!active) return redirect('/')
  return { ...active, soundOn: await getSoundOn() }
}

export interface SummaryData {
  session: WorkoutSessionRow
  sets: SetRow[]
}

/** Spec AC28: the most recently ended workout. */
export async function summaryLoader(): Promise<SummaryData | Response> {
  if (!(await getSavedProgram())) return redirect('/onboarding')
  const ended = await getLatestEndedSession()
  return ended ?? redirect('/')
}

export const WORKOUT_INTENTS = ['log-set', 'rate', 'too-hard', 'skip', 'end', 'sound'] as const
export type WorkoutIntent = (typeof WORKOUT_INTENTS)[number]

export type WorkoutActionData =
  | { ok: true; intent: WorkoutIntent }
  | { error: 'save-failed'; intent: WorkoutIntent | null }

const RATINGS: readonly Rating[] = ['easy', 'good', 'hard']

function text(form: FormData, name: string): string | null {
  const value = form.get(name)
  return typeof value === 'string' && value !== '' ? value : null
}

/** A whole number from 0 to 999, or null. */
function whole(form: FormData, name: string): number | null {
  const value = text(form, name)
  if (value === null || !/^\d{1,3}$/.test(value)) return null
  return Number(value)
}

/**
 * A slot position: catalog (1-8), added (100+) or picked (1000+, choose
 * individual exercises plan), so up to four digits; or null.
 */
function slotPosition(form: FormData): number | null {
  const value = text(form, 'position')
  if (value === null || !/^\d{1,4}$/.test(value)) return null
  return Number(value)
}

function isIntent(value: string | null): value is WorkoutIntent {
  return WORKOUT_INTENTS.some((i) => i === value)
}

function isRating(value: string | null): value is Rating {
  return RATINGS.some((r) => r === value)
}

/** Leaves the player after the end: summary, or home if nothing was logged. */
function leave(ended: EndResult): Response {
  // Replace, so Back from the summary doesn't return to the player.
  return replace(ended === 'deleted' ? '/' : '/workout/summary')
}

/** Runs one player write. A failed or malformed write returns `save-failed` (AC21, AC21a). */
export async function workoutAction({
  request,
}: ActionFunctionArgs): Promise<WorkoutActionData | Response> {
  const form = await request.formData()
  const rawIntent = text(form, 'intent')
  const intent = isIntent(rawIntent) ? rawIntent : null
  const sessionId = text(form, 'sessionId')
  const position = slotPosition(form)
  const failed: WorkoutActionData = { error: 'save-failed', intent }
  const now = new Date()
  try {
    switch (intent) {
      case 'log-set': {
        const setNumber = whole(form, 'setNumber')
        const result = whole(form, 'result')
        if (!sessionId || position === null || setNumber === null || result === null) return failed
        await logSet({ sessionId, position, setNumber, result }, now)
        break
      }
      case 'rate': {
        const rating = text(form, 'rating')
        if (!sessionId || position === null || !isRating(rating)) return failed
        // "Finish workout" on the last exercise rates it and ends the workout, in one transaction.
        if (text(form, 'finish') === 'yes') {
          return leave(await rateAndEnd({ sessionId, position, rating }, now))
        }
        await rateExercise({ sessionId, position, rating })
        break
      }
      case 'too-hard': {
        const fromSlug = text(form, 'fromSlug')
        if (!sessionId || position === null || !fromSlug) return failed
        await switchToEasier({ sessionId, position, fromSlug }, now)
        break
      }
      case 'skip': {
        if (!sessionId || position === null) return failed
        // Skipping the last exercise ends the workout (spec AC18), in one transaction.
        if (text(form, 'finish') === 'yes') return leave(await skipAndEnd({ sessionId, position }, now))
        await skipExercise({ sessionId, position })
        break
      }
      case 'end': {
        if (!sessionId) return failed
        return leave(await endSession(sessionId, now))
      }
      case 'sound': {
        const value = text(form, 'value')
        if (value !== 'on' && value !== 'off') return failed
        await setSoundOn(value === 'on')
        break
      }
      case null:
        return failed
    }
  } catch {
    // The write failed (storage full, blocked, evicted) and its transaction
    // rolled back. The player shows the save error and keeps the action for
    // a retry; the raw error is never shown.
    return failed
  }
  return { ok: true, intent }
}
