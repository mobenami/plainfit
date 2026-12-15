import { useLoaderData } from 'react-router'
import type { PlacementStep } from '../domain/exerciseTypes'
import type { ExercisesData } from './exercisesRoute'
import { OnboardingLayout } from './OnboardingLayout'

const NO_TESTS: readonly PlacementStep[] = []

/** `/exercises`: tests come only from the selection screen, so a reload on a step returns there (exercise types spec AC17). */
export function ExercisesLayout() {
  const { types, equipment, picks } = useLoaderData<ExercisesData>()
  return (
    <OnboardingLayout
      defaultTests={NO_TESTS}
      defaultTypes={types}
      defaultEquipment={equipment}
      defaultPicks={picks}
      defaultBackTo="/exercises"
    />
  )
}
