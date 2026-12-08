// Exercise types: which parts of the program the user trains, and the
// workouts that result. Rules: SPEC.md "Exercise types" and
// specs/features/20261207-1422-choose-exercise-types.md (AC1-AC19, AC24).
// Pure: no React, Dexie or clock.

import type { Catalog, PlacementTest, ProgramLevel, ProgramSlot } from '../data/catalog/types'

/** The ten types in display order. Every type but Finishers is one chain. */
export const EXERCISE_TYPES = [
  { id: 'push', label: 'Push' },
  { id: 'shoulder', label: 'Shoulders' },
  { id: 'squat', label: 'Squat' },
  { id: 'hinge', label: 'Hips' },
  { id: 'calves', label: 'Calves' },
  { id: 'pull', label: 'Pull' },
  { id: 'plank', label: 'Plank' },
  { id: 'core_front', label: 'Front core' },
  { id: 'side_plank', label: 'Side plank' },
  { id: 'finishers', label: 'Finishers' },
] as const

export type ExerciseType = (typeof EXERCISE_TYPES)[number]['id']

export const FINISHERS: ExerciseType = 'finishers'

export const ALL_TYPES: readonly ExerciseType[] = EXERCISE_TYPES.map((t) => t.id)

/**
 * Added slots get position ADDED_POSITION_BASE + the type's index (Push = 100,
 * Side plank = 108): stable per chain, so their history continues (AC14), and
 * clear of catalog positions (1-8).
 */
export const ADDED_POSITION_BASE = 100

export function isExerciseType(value: unknown): value is ExerciseType {
  return typeof value === 'string' && (ALL_TYPES as readonly string[]).includes(value)
}

/** The selection in display order without duplicates. */
export function normalizeSelection(types: readonly ExerciseType[]): ExerciseType[] {
  return ALL_TYPES.filter((t) => types.includes(t))
}

/** AC2: at least one type besides Finishers. */
export function isValidSelection(types: readonly ExerciseType[]): boolean {
  return types.some((t) => t !== FINISHERS)
}

export function isAllTypes(types: readonly ExerciseType[]): boolean {
  return ALL_TYPES.every((t) => types.includes(t))
}

/** The type a slot belongs to: Finishers for every finisher, else its chain's type. */
export function typeOfSlot(slot: Pick<ProgramSlot, 'chain' | 'isFinisher'>): ExerciseType | null {
  if (slot.isFinisher) return FINISHERS
  return isExerciseType(slot.chain) && slot.chain !== FINISHERS ? slot.chain : null
}

/** A placement test step: its path segment, type, test and the chain it places. */
export const PLACEMENT_STEPS = [
  { step: 'push-ups', type: 'push', test: 'push_ups_max', chain: 'push' },
  { step: 'squats', type: 'squat', test: 'squats_60s', chain: 'squat' },
  { step: 'plank', type: 'plank', test: 'plank_sec', chain: 'plank' },
] as const satisfies readonly { step: string; type: ExerciseType; test: PlacementTest; chain: string }[]

export type PlacementStep = (typeof PLACEMENT_STEPS)[number]['step']

export const ALL_STEPS: readonly PlacementStep[] = PLACEMENT_STEPS.map((s) => s.step)

export function isPlacementStep(value: unknown): value is PlacementStep {
  return typeof value === 'string' && (ALL_STEPS as readonly string[]).includes(value)
}

/** AC3: the tests for the selected tested types, in test order. */
export function testsFor(types: readonly ExerciseType[]): PlacementStep[] {
  return PLACEMENT_STEPS.filter((s) => types.includes(s.type)).map((s) => s.step)
}

/** The steps in test order, whatever order they were given in. */
export function orderSteps(steps: readonly PlacementStep[]): PlacementStep[] {
  return ALL_STEPS.filter((s) => steps.includes(s))
}

const LEVEL_RANK: Record<ProgramLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 }

function catalogDaySlots(programSlug: string, dayCode: string, catalog: Catalog): ProgramSlot[] {
  return catalog.programSlots
    .filter((s) => s.programSlug === programSlug && s.dayCode === dayCode)
    .toSorted((a, b) => a.position - b.position)
}

/** The first slot of `chain` in a program, Workout A before B. */
function firstSlotOf(programSlug: string, chain: string, catalog: Catalog): ProgramSlot | undefined {
  return catalog.programSlots
    .filter((s) => s.programSlug === programSlug && s.chain === chain && !s.isFinisher)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode) || a.position - b.position)[0]
}

/**
 * AC11: the source an added slot copies. The same chain on the program's other
 * day, else the nearest program by level that has the chain (intermediate is
 * nearest to both others; between beginner and advanced, the lower).
 */
function sourceSlot(programSlug: string, dayCode: string, chain: string, catalog: Catalog): ProgramSlot {
  const sameProgram = catalog.programSlots
    .filter((s) => s.programSlug === programSlug && s.dayCode !== dayCode && s.chain === chain && !s.isFinisher)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode) || a.position - b.position)[0]
  if (sameProgram) return sameProgram
  const program = catalog.programs.find((p) => p.slug === programSlug)
  if (!program) throw new Error(`Program ${programSlug} is not in the catalog`)
  const rank = LEVEL_RANK[program.level]
  const others = catalog.programs
    .filter((p) => p.slug !== programSlug)
    .toSorted(
      (a, b) =>
        Math.abs(LEVEL_RANK[a.level] - rank) - Math.abs(LEVEL_RANK[b.level] - rank) ||
        LEVEL_RANK[a.level] - LEVEL_RANK[b.level],
    )
  for (const other of others) {
    const slot = firstSlotOf(other.slug, chain, catalog)
    if (slot) return slot
  }
  throw new Error(`No program has a slot for chain ${chain}`)
}

function addedSlot(programSlug: string, dayCode: string, type: ExerciseType, catalog: Catalog): ProgramSlot {
  const source = sourceSlot(programSlug, dayCode, type, catalog)
  return {
    ...source,
    programSlug,
    dayCode,
    position: ADDED_POSITION_BASE + ALL_TYPES.indexOf(type),
    isFinisher: false,
  }
}

/**
 * AC10-AC12: a day's slots for a selection, in workout order. Unselected types
 * are dropped. A day left with no non-finisher slot gets every selected
 * non-finisher type added, in type order, before its finisher.
 */
export function adaptedDaySlots(
  programSlug: string,
  dayCode: string,
  types: readonly ExerciseType[],
  catalog: Catalog,
): ProgramSlot[] {
  const kept = catalogDaySlots(programSlug, dayCode, catalog).filter((s) => {
    const type = typeOfSlot(s)
    return type !== null && types.includes(type)
  })
  const main = kept.filter((s) => !s.isFinisher)
  const finishers = kept.filter((s) => s.isFinisher)
  if (main.length > 0) return [...main, ...finishers]
  const added = normalizeSelection(types)
    .filter((t) => t !== FINISHERS)
    .map((t) => addedSlot(programSlug, dayCode, t, catalog))
  return [...added, ...finishers]
}

/**
 * The slot at a position of a stored workout: a catalog slot, or an added slot
 * rebuilt from its position. Independent of the current selection, so a
 * workout in progress keeps working after the selection changes (AC21).
 */
export function slotFor(programSlug: string, dayCode: string, position: number, catalog: Catalog): ProgramSlot {
  if (position >= ADDED_POSITION_BASE) {
    const type = ALL_TYPES[position - ADDED_POSITION_BASE]
    if (type === undefined || type === FINISHERS) throw new Error(`No added slot at position ${position}`)
    return addedSlot(programSlug, dayCode, type, catalog)
  }
  const slot = catalog.programSlots.find(
    (s) => s.programSlug === programSlug && s.dayCode === dayCode && s.position === position,
  )
  if (!slot) throw new Error(`No slot ${programSlug} ${dayCode} ${position}`)
  return slot
}

/** Every adapted slot of a program: Workout A's, then B's. */
export function programSlots(programSlug: string, types: readonly ExerciseType[], catalog: Catalog): ProgramSlot[] {
  return catalog.programDays
    .filter((d) => d.programSlug === programSlug)
    .toSorted((a, b) => a.dayCode.localeCompare(b.dayCode))
    .flatMap((d) => adaptedDaySlots(programSlug, d.dayCode, types, catalog))
}

/** The adapted program's chains in slot order (Workout A, then B). */
export function programChains(programSlug: string, types: readonly ExerciseType[], catalog: Catalog): string[] {
  const chains: string[] = []
  for (const slot of programSlots(programSlug, types, catalog)) {
    if (!chains.includes(slot.chain)) chains.push(slot.chain)
  }
  return chains
}

/** AC17, AC18: tests for selected tested types whose chain has no level yet. */
export function testsNeeded(
  types: readonly ExerciseType[],
  levels: readonly { chain: string }[],
): PlacementStep[] {
  return PLACEMENT_STEPS.filter(
    (s) => types.includes(s.type) && !levels.some((l) => l.chain === s.chain),
  ).map((s) => s.step)
}

/**
 * AC17, AC19: the levels a selection adds. Every chain of the adapted program
 * without a level gets one: a tested chain from its new test's level
 * (`testLevel`), any other chain its slot's default level. Chains the
 * workouts don't use get none.
 */
export function levelsForSelection(input: {
  programSlug: string
  types: readonly ExerciseType[]
  levels: readonly { chain: string }[]
  testLevel: (chain: string) => number | null
  catalog: Catalog
}): { chain: string; level: number }[] {
  const added: { chain: string; level: number }[] = []
  for (const slot of programSlots(input.programSlug, input.types, input.catalog)) {
    if (input.levels.some((l) => l.chain === slot.chain)) continue
    if (added.some((l) => l.chain === slot.chain)) continue
    const tested = PLACEMENT_STEPS.some((s) => s.chain === slot.chain)
    const level = tested ? input.testLevel(slot.chain) : slot.defaultLevel
    if (level === null) throw new Error(`Chain ${slot.chain} needs its placement test`)
    added.push({ chain: slot.chain, level })
  }
  return added
}

const TEST_PHRASES: Record<PlacementStep, string> = {
  'push-ups': 'push-ups',
  squats: 'squats in 60 seconds',
  plank: 'a plank hold',
}

/** AC24: "push-ups, squats in 60 seconds and a plank hold" for the given tests. */
export function retestTestsText(steps: readonly PlacementStep[]): string {
  const phrases = orderSteps(steps).map((s) => TEST_PHRASES[s])
  if (phrases.length <= 1) return phrases.join('')
  return `${phrases.slice(0, -1).join(', ')} and ${phrases.at(-1)}`
}
