import { useLoaderData } from 'react-router'
import { OnboardingLayout } from './OnboardingLayout'
import type { RetestData } from './retestRoute'

/** `/retest`: runs the saved selection's tests (exercise types spec AC23). */
export function RetestLayout() {
  const { tests, types, equipment, picks } = useLoaderData<RetestData>()
  // The forms send the saved equipment too; the retest ignores it (pull-up bar plan).
  return (
    <OnboardingLayout
      defaultTests={tests}
      defaultTypes={types}
      defaultEquipment={equipment}
      defaultPicks={picks}
      defaultBackTo="/retest"
    />
  )
}
