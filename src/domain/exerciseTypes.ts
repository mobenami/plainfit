// Exercise types: which parts of the program the user trains, and the
// workouts that result. Rules: SPEC.md "Exercise types" and
// specs/features/20261207-1422-choose-exercise-types.md (AC1-AC19, AC24).
// Pure: no React, Dexie or clock.

import type { Catalog, Equipment, Exercise, PlacementTest, ProgramLevel, ProgramSlot } from '../data/catalog/types'
import { canDo } from './equipment'

/** The ten types in display order. Every type but Finishers is one chain. Labels live in src/i18n. */
export const EXERCISE_TYPES = [
  { id: 'push' },
  { id: 'shoulder' },
  { id: 'squat' },
  { id: 'hinge' },
  { id: 'calves' },
  { id: 'pull' },
  { id: 'plank' },
  { id: 'core_front' },
  { id: 'side_plank' },
  { id: 'finishers' },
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

/**
 * A placement test step: its path segment, type, test, the chain it places and
 * the exercise it tests (a picked placement exercise reuses the step; choose
 * individual exercises spec AC7).
 */
export const PLACEMENT_STEPS = [
  { step: 'push-ups', type: 'push', test: 'push_ups_max', chain: 'push', exercise: 'push_up' },
  { step: 'squats', type: 'squat', test: 'squats_60s', chain: 'squat', exercise: 'bodyweight_squat' },
  { step: 'plank', type: 'plank', test: 'plank_sec', chain: 'plank', exercise: 'plank' },
] as const satisfies readonly {
  step: string
  type: ExerciseType
  test: PlacementTest
  chain: string
  exercise: string
}[]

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
  /**
   * The available picks (choose individual exercises spec AC12, AC13): each
   * slot of a picked type becomes one slot per pick, in group order. Pass
   * `workoutTypes` as `types` with them.
   */
  picks: readonly string[] = [],
): ProgramSlot[] {
  const kept = catalogDaySlots(programSlug, dayCode, catalog).filter((s) => {
    const type = typeOfSlot(s)
    return type !== null && types.includes(type)
  })
  const main = kept.filter((s) => !s.isFinisher)
  const finishers = kept.filter((s) => s.isFinisher)
  const slots =
    main.length > 0
      ? [...main, ...finishers]
      : [
          ...normalizeSelection(types)
            .filter((t) => t !== FINISHERS)
            .map((t) => addedSlot(programSlug, dayCode, t, catalog)),
          ...finishers,
        ]
  if (picks.length === 0) return slots
  return slots.flatMap((slot) => {
    const type = typeOfSlot(slot)
    const picked = type === null ? [] : typeExercises(type, catalog).filter((e) => picks.includes(e.slug))
    if (picked.length === 0) return [slot]
    return picked.map((exercise) => pickedSlot(slot, exercise))
  })
}

/** A picked slot: the type's slot with the exercise's own position and chain. */
function pickedSlot(base: ProgramSlot, exercise: Exercise): ProgramSlot {
  return { ...base, position: pickedPosition(exercise), chain: exercise.chain }
}

/**
 * The slot at a position of a stored workout: a catalog slot, or an added slot
 * rebuilt from its position. Independent of the current selection, so a
 * workout in progress keeps working after the selection changes (AC21).
 */
export function slotFor(programSlug: string, dayCode: string, position: number, catalog: Catalog): ProgramSlot {
  if (isPickedPosition(position)) {
    // A picked slot copies its type's slot on that day (choose individual exercises plan).
    const exercise = pickedExerciseAt(position, catalog)
    const type = typeOfExercise(exercise)
    const day = catalogDaySlots(programSlug, dayCode, catalog)
    const base =
      type === FINISHERS
        ? day.find((s) => s.isFinisher)
        : (day.find((s) => !s.isFinisher && s.chain === exercise.chain) ??
          addedSlot(programSlug, dayCode, type, catalog))
    if (!base) throw new Error(`No finisher slot on ${programSlug} ${dayCode}`)
    return pickedSlot(base, exercise)
  }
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
  /**
   * The saved picks (choose individual exercises plan, decision 2): a picked
   * type's chain gets a level only from a placement test taken now.
   */
  picks?: readonly string[]
}): { chain: string; level: number }[] {
  const picked = pickedTypes(input.picks ?? [], input.catalog)
  const added: { chain: string; level: number }[] = []
  for (const slot of programSlots(input.programSlug, input.types, input.catalog)) {
    if (input.levels.some((l) => l.chain === slot.chain)) continue
    if (added.some((l) => l.chain === slot.chain)) continue
    const tested = PLACEMENT_STEPS.some((s) => s.chain === slot.chain)
    const type = typeOfSlot(slot)
    if (type !== null && picked.includes(type)) {
      const level = tested ? input.testLevel(slot.chain) : null
      if (level !== null) added.push({ chain: slot.chain, level })
      continue
    }
    const level = tested ? input.testLevel(slot.chain) : slot.defaultLevel
    if (level === null) throw new Error(`Chain ${slot.chain} needs its placement test`)
    added.push({ chain: slot.chain, level })
  }
  return added
}

// --- Picked exercises (specs/features/20261214-2113-choose-individual-exercises.md) ---

/**
 * Every chain an exercise can be picked from, pinned: a picked slot's position
 * is PICKED_POSITION_BASE + index × 10 + level, so it must never change order.
 */
export const PICK_CHAINS = [
  'push',
  'shoulder',
  'squat',
  'hinge',
  'calves',
  'pull',
  'plank',
  'core_front',
  'side_plank',
  'jacks',
  'climbers',
  'burpee',
] as const

/** The finisher chains, in the Finishers group's order (spec Definitions). */
export const FINISHER_CHAINS: readonly string[] = ['jacks', 'climbers', 'burpee']

/** Picked slots use positions from here (catalog 1-8, added 100-108). */
export const PICKED_POSITION_BASE = 1000

/** The selection as saved: the selected types and the picked exercise slugs. */
export interface Selection {
  types: ExerciseType[]
  picks: string[]
}

/** The type an exercise belongs to: Finishers for a finisher chain, else its chain's type. */
export function typeOfExercise(exercise: Pick<Exercise, 'chain'>): ExerciseType {
  if (FINISHER_CHAINS.includes(exercise.chain)) return FINISHERS
  if (isExerciseType(exercise.chain) && exercise.chain !== FINISHERS) return exercise.chain
  throw new Error(`Chain ${exercise.chain} has no exercise type`)
}

/** AC1: a type's exercises, its chains in order and each in level order. */
export function typeExercises(type: ExerciseType, catalog: Catalog): Exercise[] {
  const chains = type === FINISHERS ? FINISHER_CHAINS : [type]
  return chains.flatMap((chain) =>
    catalog.exercises.filter((e) => e.chain === chain).toSorted((a, b) => a.level - b.level),
  )
}

/** Every pickable exercise in screen order (types in order, then each type's exercises). */
function pickOrder(catalog: Catalog): Exercise[] {
  return ALL_TYPES.flatMap((type) => typeExercises(type, catalog))
}

/** A picked slot's fixed position (AC16): one exercise per position. */
export function pickedPosition(exercise: Pick<Exercise, 'chain' | 'level'>): number {
  const index = (PICK_CHAINS as readonly string[]).indexOf(exercise.chain)
  if (index < 0 || exercise.level < 1 || exercise.level > 9) {
    throw new Error(`No picked position for ${exercise.chain} level ${exercise.level}`)
  }
  return PICKED_POSITION_BASE + index * 10 + exercise.level
}

export function isPickedPosition(position: number): boolean {
  return position >= PICKED_POSITION_BASE
}

/** The exercise a picked position stands for. */
export function pickedExerciseAt(position: number, catalog: Catalog): Exercise {
  const offset = position - PICKED_POSITION_BASE
  const chain = PICK_CHAINS[Math.floor(offset / 10)]
  const exercise = catalog.exercises.find((e) => e.chain === chain && e.level === offset % 10)
  if (offset < 0 || !exercise) throw new Error(`No picked exercise at position ${position}`)
  return exercise
}

/** Known slugs of selected types only, without duplicates, in screen order. */
export function normalizePicks(picks: readonly string[], types: readonly ExerciseType[], catalog: Catalog): string[] {
  return pickOrder(catalog)
    .filter((e) => picks.includes(e.slug) && types.includes(typeOfExercise(e)))
    .map((e) => e.slug)
}

/** Types with at least one pick (AC3). */
export function pickedTypes(picks: readonly string[], catalog: Catalog): ExerciseType[] {
  return ALL_TYPES.filter((type) => typeExercises(type, catalog).some((e) => picks.includes(e.slug)))
}

/** Selected types with no pick: "Automatic" (spec Definitions). */
export function automaticTypes(types: readonly ExerciseType[], picks: readonly string[], catalog: Catalog): ExerciseType[] {
  const picked = pickedTypes(normalizePicks(picks, types, catalog), catalog)
  return normalizeSelection(types).filter((t) => !picked.includes(t))
}

/** AC5: the picks the user's equipment allows, in screen order. */
export function availablePicks(picks: readonly string[], equipment: readonly Equipment[], catalog: Catalog): string[] {
  return pickOrder(catalog)
    .filter((e) => picks.includes(e.slug) && canDo(e, equipment))
    .map((e) => e.slug)
}

/**
 * AC5, plan decision 5: the types the workouts use. A picked type whose picks
 * the equipment doesn't allow is left out.
 */
export function workoutTypes(
  selection: Selection,
  equipment: readonly Equipment[],
  catalog: Catalog,
): ExerciseType[] {
  const picks = normalizePicks(selection.picks, selection.types, catalog)
  const picked = pickedTypes(picks, catalog)
  const available = pickedTypes(availablePicks(picks, equipment, catalog), catalog)
  return normalizeSelection(selection.types).filter((t) => !picked.includes(t) || available.includes(t))
}

/** AC4 on the available items (plan decision 5). */
export function isValidWorkoutSelection(
  selection: Selection,
  equipment: readonly Equipment[],
  catalog: Catalog,
): boolean {
  return isValidSelection(workoutTypes(selection, equipment, catalog))
}

/** AC3: "Automatic" checked clears the type's picks; unchecked leaves the type out. */
export function setAutomatic(selection: Selection, type: ExerciseType, checked: boolean, catalog: Catalog): Selection {
  const others = selection.picks.filter((slug) => !typeExercises(type, catalog).some((e) => e.slug === slug))
  const types = checked ? [...selection.types, type] : selection.types.filter((t) => t !== type)
  const normalized = normalizeSelection(types)
  return { types: normalized, picks: normalizePicks(others, normalized, catalog) }
}

/** AC3: picking selects the type; unpicking its last exercise leaves it out. */
export function setPick(selection: Selection, slug: string, checked: boolean, catalog: Catalog): Selection {
  const exercise = catalog.exercises.find((e) => e.slug === slug)
  if (!exercise) throw new Error(`No exercise with slug ${slug}`)
  const type = typeOfExercise(exercise)
  const picks = checked ? [...selection.picks, slug] : selection.picks.filter((s) => s !== slug)
  const stillPicked = pickedTypes(picks, catalog).includes(type)
  const types = checked || stillPicked ? [...selection.types, type] : selection.types.filter((t) => t !== type)
  const normalized = normalizeSelection(types)
  return { types: normalized, picks: normalizePicks(picks, normalized, catalog) }
}

/** The placement step that tests this exercise, if it is a placement exercise. */
export function placementStepFor(slug: string): PlacementStep | null {
  return PLACEMENT_STEPS.find((s) => s.exercise === slug)?.step ?? null
}

export interface SelectionSteps {
  /** Placement tests, in test order. */
  tests: PlacementStep[]
  /** Exercise tests (slugs), in screen order. */
  exerciseTests: string[]
}

/**
 * AC7: the steps after the exercises screen. A placement test for an
 * Automatic tested type whose chain has no level, or for a picked placement
 * exercise never tested (`takenSteps`); then an exercise test for every other
 * available pick never tested (`testedExercises`; plan decision 10).
 * Onboarding passes no levels and nothing taken.
 */
export function selectionSteps(input: {
  selection: Selection
  equipment: readonly Equipment[]
  levels: readonly { chain: string }[]
  takenSteps: readonly PlacementStep[]
  testedExercises: readonly string[]
  catalog: Catalog
}): SelectionSteps {
  const automatic = automaticTypes(input.selection.types, input.selection.picks, input.catalog)
  const available = availablePicks(
    normalizePicks(input.selection.picks, input.selection.types, input.catalog),
    input.equipment,
    input.catalog,
  )
  const tests = PLACEMENT_STEPS.filter(
    (s) =>
      (automatic.includes(s.type) && !input.levels.some((l) => l.chain === s.chain)) ||
      (available.includes(s.exercise) && !input.takenSteps.includes(s.step)),
  ).map((s) => s.step)
  const exerciseTests = available.filter(
    (slug) => placementStepFor(slug) === null && !input.testedExercises.includes(slug),
  )
  return { tests, exerciseTests }
}

/**
 * AC23: the retest's tests, in test order: Automatic tested types, plus a
 * picked placement exercise's own test.
 */
export function retestTests(selection: Selection, catalog: Catalog): PlacementStep[] {
  const automatic = automaticTypes(selection.types, selection.picks, catalog)
  const picks = normalizePicks(selection.picks, selection.types, catalog)
  return PLACEMENT_STEPS.filter((s) => automatic.includes(s.type) || picks.includes(s.exercise)).map((s) => s.step)
}
