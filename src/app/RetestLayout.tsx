import { useLoaderData } from 'react-router'
import { OnboardingLayout } from './OnboardingLayout'
import type { RetestData } from './retestRoute'

/** `/retest`: runs the saved selection's tests (exercise types spec AC23). */
export function RetestLayout() {
  const { tests, types } = useLoaderData<RetestData>()
  return <OnboardingLayout defaultTests={tests} defaultTypes={types} defaultBackTo="/retest" />
}
