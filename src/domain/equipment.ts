// Equipment the user has (pull-up bar spec): which exercises they can do and
// so which exercise a chain level shows. The stored chain level never changes
// because of equipment; only what it shows does. Pure.

import type { Catalog, Equipment, Exercise } from '../data/catalog/types.ts'

/** Every known equipment id, in display order. */
export const EQUIPMENT: readonly Equipment[] = ['pull_up_bar']

export function isEquipment(value: string): value is Equipment {
  return EQUIPMENT.some((e) => e === value)
}

/** Known ids only, without duplicates, in display order. */
export function normalizeEquipment(equipment: readonly string[]): Equipment[] {
  return EQUIPMENT.filter((e) => equipment.includes(e))
}

export function sameEquipment(a: readonly Equipment[], b: readonly Equipment[]): boolean {
  const left = normalizeEquipment(a)
  const right = normalizeEquipment(b)
  return left.length === right.length && left.every((e, i) => e === right[i])
}

/** The user can do this exercise with what they have. */
export function canDo(exercise: Exercise, equipment: readonly Equipment[]): boolean {
  return exercise.equipment === null || equipment.includes(exercise.equipment)
}

function chainExercises(catalog: Catalog, chain: string): Exercise[] {
  return catalog.exercises.filter((e) => e.chain === chain)
}

/**
 * AC4, AC12: the level a chain shows. The highest level at or below the
 * stored one whose exercise the user can do. Throws for a level the chain
 * doesn't have.
 */
export function shownLevel(
  catalog: Catalog,
  chain: string,
  level: number,
  equipment: readonly Equipment[],
): number {
  const exercises = chainExercises(catalog, chain)
  if (!exercises.some((e) => e.level === level)) {
    throw new Error(`No exercise for chain ${chain} at level ${level}`)
  }
  const doable = exercises.filter((e) => e.level <= level && canDo(e, equipment)).map((e) => e.level)
  if (doable.length === 0) throw new Error(`No exercise the user can do in chain ${chain}`)
  return Math.max(...doable)
}

/** The exercise a chain shows at the stored level (AC12). */
export function shownExercise(
  catalog: Catalog,
  chain: string,
  level: number,
  equipment: readonly Equipment[],
): Exercise {
  const shown = shownLevel(catalog, chain, level, equipment)
  const exercise = catalog.exercises.find((e) => e.chain === chain && e.level === shown)
  if (!exercise) throw new Error(`No exercise for chain ${chain} at level ${shown}`)
  return exercise
}

/** AC9, AC10: the highest level the user can do in a chain: its top for progression. */
export function availableTopLevel(catalog: Catalog, chain: string, equipment: readonly Equipment[]): number {
  const doable = chainExercises(catalog, chain)
    .filter((e) => canDo(e, equipment))
    .map((e) => e.level)
  if (doable.length === 0) throw new Error(`No exercise the user can do in chain ${chain}`)
  return Math.max(...doable)
}

/**
 * AC13: where a chain's counting history starts (ISO time). The later of the
 * level's last change and the equipment's last change when the stored level
 * needs equipment, since then a toggle changed the exercise shown. Otherwise
 * the level's last change. Exact while there is one kind of equipment.
 */
export function historySince(
  catalog: Catalog,
  chain: string,
  level: number,
  levelUpdatedAt: string,
  equipmentChangedAt: string | null,
): string {
  const exercise = catalog.exercises.find((e) => e.chain === chain && e.level === level)
  if (!exercise) throw new Error(`No exercise for chain ${chain} at level ${level}`)
  if (exercise.equipment === null || equipmentChangedAt === null) return levelUpdatedAt
  return equipmentChangedAt > levelUpdatedAt ? equipmentChangedAt : levelUpdatedAt
}
