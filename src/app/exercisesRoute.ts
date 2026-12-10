import { redirect, type ActionFunctionArgs } from 'react-router'
import { saveExerciseTypes } from '../data/exerciseTypesRepository'
import { getSavedProgram } from '../data/onboardingRepository'
import type { ExerciseType } from '../domain/exerciseTypes'
import type { Equipment } from '../data/catalog/types'
import type { PlacementActionData } from './loaders'
import { parsePlacementForm } from './parsePlacementForm'

export interface ExercisesData {
  /** The saved selection (all types without one). */
  types: ExerciseType[]
  /** The saved equipment (pull-up bar spec AC5). */
  equipment: Equipment[]
  /** Chains that have a level: re-adding them needs no test (exercise types spec AC18). */
  chainsWithLevel: string[]
}

/** `/exercises` and its steps: only with a program (exercise types spec AC15). */
export async function exercisesLoader(): Promise<ExercisesData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  return { types: saved.exerciseTypes, equipment: saved.equipment, chainsWithLevel: saved.chainLevels.map((c) => c.chain) }
}

/**
 * "Save" on `/exercises` or its last test step (AC16, AC17): saves the
 * selection, new levels and any added-type test, then opens home.
 */
export async function exercisesAction({
  request,
}: ActionFunctionArgs): Promise<PlacementActionData | Response> {
  const form = parsePlacementForm(await request.formData())
  if (!form) return { error: 'save-failed' }
  try {
    await saveExerciseTypes({
      types: form.types,
      equipment: form.equipment,
      tests: form.tests,
      results: form.results,
      now: new Date(),
    })
  } catch {
    // Nothing was saved: the transaction rolled back. The screen keeps its
    // choices and shows the AC20 error with "Try again".
    return { error: 'save-failed' }
  }
  return redirect('/')
}
