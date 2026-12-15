// What home and history show from past workouts: the weekly streak, the "New"
// tag, the progress series per chain and the date format.
// Rules: specs/features/20261203-1615-full-home-and-history.md (AC1-AC17).

import type { Catalog, Exercise } from '../data/catalog/types'
import type { ChainLevel } from './placement'
import { programWeek } from './progression'
import type { TextFormats } from './textFormats'
import { formatAmount } from './workout'

export interface Streak {
  /** Complete weeks in a row (AC2). 0 hides the "-week streak" part. */
  weeks: number
  /** Counted workouts in the current program week. */
  thisWeek: number
}

/**
 * AC1-AC3. `countedEndedAt` holds the end time of every counted workout (ended,
 * at least one logged set). Weeks are program weeks from `startedAt`; a week is
 * complete with at least `perWeek` workouts. The streak ends with the current
 * week if it is complete, else with the week before.
 */
export function streak(input: {
  startedAt: Date
  countedEndedAt: Date[]
  perWeek: number
  now: Date
}): Streak {
  const perWeek = new Map<number, number>()
  for (const endedAt of input.countedEndedAt) {
    const week = programWeek(input.startedAt, endedAt)
    if (week < 1) continue
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1)
  }
  const current = programWeek(input.startedAt, input.now)
  const complete = (week: number) => (perWeek.get(week) ?? 0) >= input.perWeek
  let week = complete(current) ? current : current - 1
  let weeks = 0
  while (week >= 1 && complete(week)) {
    weeks += 1
    week -= 1
  }
  return { weeks, thisWeek: perWeek.get(current) ?? 0 }
}

/**
 * AC5-AC6. Slugs of the exercises to tag "New": not the variant the chain
 * started at after the (first) placement test, and never logged in an ended
 * workout. A chain with no starting level has no starting variant.
 */
export function newVariantSlugs(input: {
  exercises: Exercise[]
  startingLevels: ChainLevel[]
  loggedSlugs: ReadonlySet<string>
  /**
   * Picked exercises (choose individual exercises plan, decision 4): "New"
   * while never logged, once the user has trained (`hasTrained`), so the
   * exercises picked before the first workout aren't tagged.
   */
  pickedSlugs?: readonly string[]
  hasTrained?: boolean
}): Set<string> {
  const tagged = new Set<string>()
  for (const exercise of input.exercises) {
    if (input.pickedSlugs?.includes(exercise.slug)) {
      if (input.hasTrained && !input.loggedSlugs.has(exercise.slug)) tagged.add(exercise.slug)
      continue
    }
    const start = input.startingLevels.find((c) => c.chain === exercise.chain)
    if (start?.level === exercise.level) continue
    if (input.loggedSlugs.has(exercise.slug)) continue
    tagged.add(exercise.slug)
  }
  return tagged
}

export interface HistorySet {
  exerciseSlug: string
  result: number
  createdAt: Date
}

export interface HistorySession {
  endedAt: Date
  sets: HistorySet[]
}

export interface ProgressPoint {
  /** "Dec 1" */
  date: string
  exerciseSlug: string
  exercise: string
  value: number
  /** "6 reps", "12 reps each side", "20 s" */
  best: string
}

export interface ChainSeries {
  chain: string
  /** The most recently logged exercise in the chain (AC16). */
  title: string
  /** Oldest first. */
  points: ProgressPoint[]
}

/**
 * AC15-AC17. One series per chain with logged sets, one point per workout:
 * the highest result in that chain, the later variant on a tie. Chains follow
 * the order they first appear in `programSlug` (Workout A's slots, then B's);
 * other chains come after, by title.
 */
export function progressSeries(input: {
  sessions: HistorySession[]
  programSlug: string
  /** Localized to the screen's language: titles and point names come from it. */
  catalog: Catalog
  formats: TextFormats
  now: Date
}): ChainSeries[] {
  const { catalog } = input
  const exerciseFor = (slug: string): Exercise => {
    const exercise = catalog.exercises.find((e) => e.slug === slug)
    if (!exercise) throw new Error(`No exercise with slug ${slug}`)
    return exercise
  }

  const byChain = new Map<string, { points: ProgressPoint[]; latest: HistorySet }>()
  const sessions = input.sessions.toSorted((a, b) => a.endedAt.getTime() - b.endedAt.getTime())
  for (const session of sessions) {
    const best = new Map<string, HistorySet>()
    for (const set of session.sets) {
      const chain = exerciseFor(set.exerciseSlug).chain
      const current = best.get(chain)
      // Highest result; on a tie the later set, so the later variant wins.
      if (
        !current ||
        set.result > current.result ||
        (set.result === current.result && set.createdAt >= current.createdAt)
      ) {
        best.set(chain, set)
      }
      const entry = byChain.get(chain)
      if (!entry) byChain.set(chain, { points: [], latest: set })
      else if (set.createdAt >= entry.latest.createdAt) entry.latest = set
    }
    for (const [chain, set] of best) {
      const exercise = exerciseFor(set.exerciseSlug)
      byChain.get(chain)?.points.push({
        date: input.formats.workoutDate(session.endedAt, input.now),
        exerciseSlug: exercise.slug,
        exercise: exercise.name,
        value: set.result,
        best: formatAmount(set.result, exercise.measure, exercise.perSide, input.formats),
      })
    }
  }

  const programOrder: string[] = []
  const days = catalog.programDays
    .filter((d) => d.programSlug === input.programSlug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode))
  for (const day of days) {
    const slots = catalog.programSlots
      .filter((s) => s.programSlug === input.programSlug && s.dayCode === day.dayCode)
      .toSorted((a, b) => a.position - b.position)
    for (const slot of slots) if (!programOrder.includes(slot.chain)) programOrder.push(slot.chain)
  }

  const series: ChainSeries[] = [...byChain].map(([chain, { points, latest }]) => ({
    chain,
    title: exerciseFor(latest.exerciseSlug).name,
    points,
  }))
  const rank = (s: ChainSeries) => {
    const index = programOrder.indexOf(s.chain)
    return index === -1 ? programOrder.length : index
  }
  return series.toSorted((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title))
}
