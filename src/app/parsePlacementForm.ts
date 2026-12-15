import {
  isExerciseType,
  isPlacementStep,
  isValidWorkoutSelection,
  normalizePicks,
  normalizeSelection,
  placementStepFor,
  orderSteps,
  type ExerciseType,
  type PlacementStep,
} from '../domain/exerciseTypes'
import type { PlacementResults } from '../domain/placement'
import { isEquipment, normalizeEquipment } from '../domain/equipment'
import type { Equipment } from '../data/catalog/types'
import { catalog } from '../data/catalog'

export const PLACEMENT_MAX = 999

const FIELDS = {
  pushUpsMax: 'pushUps',
  squats60s: 'squats',
  plankSec: 'plankSec',
} as const satisfies Record<keyof PlacementResults, string>

/** The form fields that carry the selection and the steps run (exercise types spec). */
export const SELECTION_FIELDS = {
  types: 'types',
  equipment: 'equipment',
  tests: 'tests',
  picks: 'picks',
  exerciseTests: 'exerciseTests',
} as const

/** The field carrying one exercise test's result (choose individual exercises spec AC8). */
export const EXERCISE_TEST_PREFIX = 'test.'
export const exerciseTestField = (slug: string) => `${EXERCISE_TEST_PREFIX}${slug}`

const FIELD_FOR_STEP: Record<PlacementStep, keyof PlacementResults> = {
  'push-ups': 'pushUpsMax',
  squats: 'squats60s',
  plank: 'plankSec',
}

export interface PlacementForm {
  types: ExerciseType[]
  /** The equipment the user has (pull-up bar spec). */
  equipment: Equipment[]
  /** The tests run, in test order. */
  tests: PlacementStep[]
  /** null for every test not run. */
  results: PlacementResults
  /** The picked exercises, in screen order (choose individual exercises spec). */
  picks: string[]
  /** The exercise tests run, in screen order (AC7). */
  exerciseTests: string[]
  /** One result per exercise test (AC8). */
  exerciseResults: Record<string, number>
}

function wholeInRange(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null
  const n = Number(value.trim())
  return n <= PLACEMENT_MAX ? n : null
}

/** A comma-separated list field; null when missing. "" is the empty list. */
function list(form: FormData, field: string): string[] | null {
  const value = form.get(field)
  if (typeof value !== 'string') return null
  return value === '' ? [] : value.split(',')
}

/**
 * Reads a placement submission: the selected types (a valid selection), the
 * equipment (known ids; the field is required, so a stray form can't drop it), the
 * tests run (no duplicates), and a whole number from 0 to 999 for each test
 * run and nothing for the others. Anything else: null.
 */
export function parsePlacementForm(form: FormData): PlacementForm | null {
  const rawTypes = list(form, SELECTION_FIELDS.types)
  const rawEquipment = list(form, SELECTION_FIELDS.equipment)
  const rawTests = list(form, SELECTION_FIELDS.tests)
  const rawPicks = list(form, SELECTION_FIELDS.picks)
  const rawExerciseTests = list(form, SELECTION_FIELDS.exerciseTests)
  if (!rawTypes || !rawEquipment || !rawTests || !rawPicks || !rawExerciseTests) return null
  if (!rawTypes.every(isExerciseType) || !rawEquipment.every(isEquipment) || !rawTests.every(isPlacementStep)) {
    return null
  }
  const types = normalizeSelection(rawTypes)
  const tests = orderSteps(rawTests)
  const equipment = normalizeEquipment(rawEquipment)
  // Known slugs of selected types only, each once (choose individual exercises spec AC3).
  const picks = normalizePicks(rawPicks, types, catalog)
  if (picks.length !== rawPicks.length || tests.length !== rawTests.length) return null
  // AC4 on the available items (plan decision 5, 9).
  if (!isValidWorkoutSelection({ types, picks }, equipment, catalog)) return null
  // Exercise tests: picked, not placement exercises, each once, in screen order.
  const exerciseTests = picks.filter((slug) => rawExerciseTests.includes(slug))
  if (
    exerciseTests.length !== rawExerciseTests.length ||
    exerciseTests.some((slug) => placementStepFor(slug) !== null) ||
    exerciseTests.join() !== rawExerciseTests.join()
  ) {
    return null
  }
  const exerciseResults: Record<string, number> = {}
  for (const slug of exerciseTests) {
    const value = wholeInRange(form.get(exerciseTestField(slug)))
    if (value === null) return null
    exerciseResults[slug] = value
  }
  for (const key of form.keys()) {
    if (key.startsWith(EXERCISE_TEST_PREFIX) && !exerciseTests.includes(key.slice(EXERCISE_TEST_PREFIX.length))) {
      return null
    }
  }

  const results: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }
  for (const [field, name] of Object.entries(FIELDS) as [keyof PlacementResults, string][]) {
    // Safe: Object.entries of FIELDS, whose keys are exactly keyof PlacementResults.
    const run = tests.some((step) => FIELD_FOR_STEP[step] === field)
    const raw = form.get(name)
    if (!run) {
      if (raw !== null) return null
      continue
    }
    const value = wholeInRange(raw)
    if (value === null) return null
    results[field] = value
  }
  return { types, equipment, tests, results, picks, exerciseTests, exerciseResults }
}

export const PLACEMENT_FIELDS = FIELDS
