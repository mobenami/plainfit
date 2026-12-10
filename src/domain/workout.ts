// The workout player's pure state: which step comes next, given the session's
// plan and the sets logged so far, plus the text formats the player uses.

import type { Catalog, Measure } from '../data/catalog/types'
import type { TextFormats } from './textFormats'

export type Rating = 'easy' | 'good' | 'hard'

/** What a session prescribes for one slot, fixed when the session starts. */
export interface SessionPlanEntry {
  position: number
  chain: string
  exerciseSlug: string
  /** Set count before any deload: the base the next session builds on. */
  baseSets: number
  /** Sets this session (baseSets minus one in a deload week). */
  sets: number
  target: number
  /**
   * The chain's top level with the equipment the user had at the start
   * (pull-up bar spec AC14). Missing in plans from before the bar: no equipment.
   */
  topLevel?: number
}

/** One logged set as the domain sees it. */
export interface LoggedSet {
  slotPosition: number
  exerciseSlug: string
  setNumber: number
  target: number
  result: number
  rating: Rating | null
  createdAt: string
}

/** A level change or extra set from a session, shown as a summary card. */
export type LevelChange =
  | { kind: 'up' | 'down' | 'too-hard'; position: number; chain: string; fromSlug: string; toSlug: string }
  | { kind: 'extra-set'; position: number; chain: string; exerciseSlug: string; sets: number }

export type WorkoutStep =
  | { kind: 'set'; position: number; setNumber: number }
  | { kind: 'rating'; position: number }
  | { kind: 'done' }

/**
 * The first thing still to do: the first set not yet logged, or the rating of
 * a slot whose sets are all logged but unrated. Skipped slots are passed over.
 * Set numbers count every set in the slot, so after "Too hard / pain" the
 * easier variant carries on from the same set number.
 */
export function currentStep(
  plan: SessionPlanEntry[],
  sets: LoggedSet[],
  skipped: number[],
): WorkoutStep {
  // The plan's order is the workout order (exercise types plan, decision 3).
  for (const entry of plan) {
    if (skipped.includes(entry.position)) continue
    const slotSets = sets.filter((s) => s.slotPosition === entry.position)
    if (slotSets.length < entry.sets) {
      return { kind: 'set', position: entry.position, setNumber: slotSets.length + 1 }
    }
    if (slotSets.some((s) => s.rating === null)) return { kind: 'rating', position: entry.position }
  }
  return { kind: 'done' }
}

/** Whether `position` is the last slot of the plan (in plan order) that is not skipped. */
export function isLastSlot(plan: SessionPlanEntry[], skipped: number[], position: number): boolean {
  const index = plan.findIndex((e) => e.position === position)
  const remaining = plan.slice(index + 1).filter((e) => !skipped.includes(e.position))
  return remaining.length === 0
}

/** "9 reps", "12 reps each side", "20 s", "20 s each side" (or the same in Hebrew). */
export function formatAmount(amount: number, measure: Measure, perSide: boolean, formats: TextFormats): string {
  return `${amount} ${formats.unit(measure, perSide)}`
}

export interface SummaryLine {
  exerciseSlug: string
  results: number[]
}

/**
 * One line per exercise with logged sets, in plan (workout) order and then in the order
 * logged. A slot changed with "Too hard / pain" gives one line per variant.
 */
export function summaryLines(plan: SessionPlanEntry[], sets: LoggedSet[]): SummaryLine[] {
  const lines: SummaryLine[] = []
  for (const entry of plan) {
    const slotSets = sets
      .filter((s) => s.slotPosition === entry.position)
      .toSorted((a, b) => a.setNumber - b.setNumber)
    const slotStart = lines.length
    for (const set of slotSets) {
      const line = lines.length > slotStart ? lines.at(-1) : undefined
      if (line?.exerciseSlug === set.exerciseSlug) line.results.push(set.result)
      else lines.push({ exerciseSlug: set.exerciseSlug, results: [set.result] })
    }
  }
  return lines
}

/** A summary line ready to show, with its exercise for the thumbnail (exercise illustrations AC7). */
export interface FormattedLine {
  exerciseSlug: string
  text: string
}

/**
 * The summary's lines as text: "Bodyweight Squat: 9, 8 reps". Pass the catalog
 * localized to the screen's language. Shared by the
 * summary, home's last workout and the history detail (history spec AC8, AC14).
 */
export function formatSummaryLines(
  plan: SessionPlanEntry[],
  sets: LoggedSet[],
  catalog: Catalog,
  formats: TextFormats,
): FormattedLine[] {
  return summaryLines(plan, sets).map((line) => {
    const exercise = catalog.exercises.find((e) => e.slug === line.exerciseSlug)
    if (!exercise) throw new Error(`No exercise with slug ${line.exerciseSlug}`)
    return {
      exerciseSlug: line.exerciseSlug,
      text: `${exercise.name}: ${line.results.join(', ')} ${formats.unit(exercise.measure, exercise.perSide)}`,
    }
  })
}

/** Day A and Day B alternate. */
export function nextDayCode(dayCode: string): string {
  return dayCode === 'A' ? 'B' : 'A'
}
