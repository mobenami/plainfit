// Progression: targets, set counts and level changes, computed from history.
// Rules: SPEC.md "Progression logic", as decided in
// specs/features/20261203-1242-workout-player.md (AC30-AC40). Pure: time is a
// parameter and nothing here reads the clock, Dexie or the network.

import type { Catalog, Equipment, ProgramSlot } from '../data/catalog/types'
import { availableTopLevel, shownExercise } from './equipment'
import type { LevelChange, LoggedSet, Rating, SessionPlanEntry } from './workout'

/** A slot's allowed target range. */
export type TargetRange = Pick<ProgramSlot, 'targetMin' | 'targetMax'>

const MAX_SETS = 5
const BREAK_DAYS = 7
const DELOAD_EVERY_WEEKS = 5

function clamp(value: number, range: TargetRange): number {
  return Math.min(range.targetMax, Math.max(range.targetMin, value))
}

/** floor(value × percent / 100) in integer maths, so 65% of 20 is 13, never 12.999. */
function percentOf(value: number, percent: number): number {
  return Math.floor((value * percent) / 100)
}

/** AC30: ~65% of the placement result, rounded down and clamped; target_min without one. */
export function initialTarget(range: TargetRange, placementValue: number | null): number {
  if (placementValue === null) return range.targetMin
  return clamp(percentOf(placementValue, 65), range)
}

export type SlotOutcome = { kind: 'target'; target: number } | { kind: 'max' } | { kind: 'drop' }

/**
 * AC31: what a slot's logged sets mean for it. `max`: every set reached
 * target_max. `drop`: missed by 3 or more at target_min. Otherwise the next
 * target. "Missed by" is the target minus the worst set. No rating (the
 * workout ended before it) counts as "good".
 */
export function slotOutcome(
  last: { target: number; results: number[]; rating: Rating | null },
  range: TargetRange,
): SlotOutcome {
  if (last.results.length === 0) throw new Error('slotOutcome needs at least one logged set')
  const { target } = last
  const worst = Math.min(...last.results)
  if (worst >= range.targetMax) return { kind: 'max' }
  if (worst >= target) {
    const rating = last.rating ?? 'good'
    if (rating === 'hard') return { kind: 'target', target }
    const step = rating === 'easy' ? 2 : 1
    return { kind: 'target', target: Math.min(range.targetMax, target + step) }
  }
  const missedBy = target - worst
  if (missedBy <= 2) return { kind: 'target', target }
  if (target > range.targetMin) return { kind: 'target', target: Math.max(range.targetMin, target - 2) }
  return { kind: 'drop' }
}

/** The slot's most recent session in its counting history. */
export interface LastSlotSession {
  target: number
  results: number[]
  rating: Rating | null
  baseSets: number
  /** "Too hard / pain" was used in this slot that session (AC19, AC34). */
  tooHard: boolean
  /**
   * The chain's available top level when that session was planned (pull-up
   * bar spec). Omitted means the same as now.
   */
  topLevel?: number
}

export interface Prescription {
  target: number
  baseSets: number
}

/**
 * AC30-AC35: target and base set count for one slot at session start.
 * `placementValue` is the placement result for the slot's chain, or null when
 * the chain has no placement test or its level changed since placement.
 */
export function prescribeSlot(input: {
  slot: ProgramSlot
  level: number
  topLevel: number
  placementValue: number | null
  last: LastSlotSession | null
}): Prescription {
  const { slot, last } = input
  if (!last) return { target: initialTarget(slot, input.placementValue), baseSets: slot.sets }
  const outcome = slotOutcome(last, slot)
  switch (outcome.kind) {
    case 'target':
      return { target: outcome.target, baseSets: last.baseSets }
    case 'max':
      // After "Too hard / pain" no level change followed (AC34).
      if (last.tooHard) return { target: slot.targetMax, baseSets: last.baseSets }
      // Top of the chain: one more set, up to 5 (AC32). The last session's own
      // top counts too: maxed at a top that a bar since raised, it ended with
      // no level up, so the extra set stands (pull-up bar spec AC10).
      if (input.level >= Math.min(input.topLevel, last.topLevel ?? input.topLevel)) {
        return { target: slot.targetMin, baseSets: Math.min(MAX_SETS, last.baseSets + 1) }
      }
      // A level up followed, so the slot restarts (normally no history reaches here).
      return { target: slot.targetMin, baseSets: slot.sets }
    case 'drop':
      return { target: slot.targetMin, baseSets: last.baseSets }
  }
}

/** Whole calendar days from a to b, in local time. */
function calendarDaysBetween(a: Date, b: Date): number {
  const dayA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const dayB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((dayB - dayA) / 86_400_000)
}

/** AC37: the last workout ended 7 or more calendar days ago. A first workout is never a break. */
export function isBreak(lastEndedAt: Date | null, now: Date): boolean {
  return lastEndedAt !== null && calendarDaysBetween(lastEndedAt, now) >= BREAK_DAYS
}

/** AC37: floor(85%) of the target, clamped. */
export function applyBreak(target: number, range: TargetRange): number {
  return clamp(percentOf(target, 85), range)
}

/** AC38: week 1 starts on the day the program was assigned. */
export function programWeek(startedAt: Date, now: Date): number {
  return Math.floor(calendarDaysBetween(startedAt, now) / 7) + 1
}

/** AC38: weeks 5, 10, 15 and so on. */
export function isDeloadWeek(week: number): boolean {
  return week > 0 && week % DELOAD_EVERY_WEEKS === 0
}

/** AC38: one set fewer, minimum 1. */
export function applyDeload(baseSets: number): number {
  return Math.max(1, baseSets - 1)
}

export interface PlanSlotInput {
  slot: ProgramSlot
  /** The stored chain level; the plan shows the level the equipment allows (pull-up bar spec AC12). */
  level: number
  placementValue: number | null
  last: LastSlotSession | null
}

/**
 * AC30-AC40: the plan of a new session, from each slot's inputs. The plan keeps
 * the slots' order, which is the workout order (an added slot comes before the
 * finisher whatever its position; exercise types plan, decision 3).
 */
export function planSession(
  slots: PlanSlotInput[],
  options: { onBreak: boolean; deload: boolean; equipment: readonly Equipment[] },
  catalog: Catalog,
): SessionPlanEntry[] {
  return slots.map(({ slot, level, placementValue, last }) => {
    const exercise = shownExercise(catalog, slot.chain, level, options.equipment)
    const top = availableTopLevel(catalog, slot.chain, options.equipment)
    const prescription = prescribeSlot({
      slot,
      level: exercise.level,
      topLevel: top,
      placementValue,
      last,
    })
    return {
      position: slot.position,
      chain: slot.chain,
      exerciseSlug: exercise.slug,
      baseSets: prescription.baseSets,
      sets: options.deload ? applyDeload(prescription.baseSets) : prescription.baseSets,
      target: options.onBreak ? applyBreak(prescription.target, slot) : prescription.target,
      topLevel: top,
    }
  })
}

export interface SessionEndInput {
  plan: SessionPlanEntry[]
  slots: ProgramSlot[]
  sets: LoggedSet[]
  skipped: number[]
  /** Changes already recorded in the session ("Too hard / pain"). */
  recorded: LevelChange[]
}

export interface SessionEndResult {
  /** New level per chain that changed. */
  levels: { chain: string; level: number }[]
  /** Cards for this session's end, in workout (plan) order. */
  changes: LevelChange[]
}

/**
 * AC19, AC32, AC33, AC35: level changes when a session ends. Slots that were
 * skipped, have no logged sets, or used "Too hard / pain" don't change.
 */
export function endOfSessionChanges(input: SessionEndInput, catalog: Catalog): SessionEndResult {
  const levels: SessionEndResult['levels'] = []
  const changes: LevelChange[] = []
  // Plan order is workout order (exercise types plan, decision 3).
  for (const entry of input.plan) {
    if (input.skipped.includes(entry.position)) continue
    if (input.recorded.some((c) => c.kind === 'too-hard' && c.position === entry.position)) continue
    const slotSets = input.sets.filter(
      (s) => s.slotPosition === entry.position && s.exerciseSlug === entry.exerciseSlug,
    )
    if (slotSets.length === 0) continue
    const slot = input.slots.find((s) => s.position === entry.position)
    if (!slot) throw new Error(`No slot at position ${entry.position}`)
    const exercise = catalog.exercises.find((e) => e.slug === entry.exerciseSlug)
    if (!exercise) throw new Error(`No exercise ${entry.exerciseSlug}`)
    const outcome = slotOutcome(
      { target: entry.target, results: slotSets.map((s) => s.result), rating: slotSets[0]?.rating ?? null },
      slot,
    )
    const base = { position: entry.position, chain: entry.chain }
    if (outcome.kind === 'max') {
      // The top with the equipment the session started with (pull-up bar spec AC14);
      // a plan from before the bar had none.
      const top = entry.topLevel ?? availableTopLevel(catalog, entry.chain, [])
      if (exercise.level < top) {
        const next = exerciseIn(catalog, entry.chain, exercise.level + 1)
        levels.push({ chain: entry.chain, level: next.level })
        changes.push({ ...base, kind: 'up', fromSlug: exercise.slug, toSlug: next.slug })
      } else if (entry.baseSets < MAX_SETS) {
        changes.push({ ...base, kind: 'extra-set', exerciseSlug: exercise.slug, sets: entry.baseSets + 1 })
      }
    } else if (outcome.kind === 'drop' && exercise.level > 1) {
      const previous = exerciseIn(catalog, entry.chain, exercise.level - 1)
      levels.push({ chain: entry.chain, level: previous.level })
      changes.push({ ...base, kind: 'down', fromSlug: exercise.slug, toSlug: previous.slug })
    }
  }
  return { levels, changes }
}

function exerciseIn(catalog: Catalog, chain: string, level: number) {
  const exercise = catalog.exercises.find((e) => e.chain === chain && e.level === level)
  if (!exercise) throw new Error(`No exercise for chain ${chain} at level ${level}`)
  return exercise
}

