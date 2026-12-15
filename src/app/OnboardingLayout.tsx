import { useCallback, useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import { ALL_STEPS, ALL_TYPES, type ExerciseType, type PlacementStep } from '../domain/exerciseTypes'
import { stepPaths } from '../screens/placement/steps'
import type { Equipment } from '../data/catalog/types'
import type { OnboardingDraft, OnboardingDraftContext } from './useOnboardingDraft'

interface OnboardingLayoutProps {
  /** Tests when the draft has none (exercise types plan, decision 7). */
  defaultTests?: readonly PlacementStep[]
  /** Types when the draft has none. */
  defaultTypes?: readonly ExerciseType[]
  /** Equipment when the draft has none: none in onboarding (pull-up bar spec AC6). */
  defaultEquipment?: readonly Equipment[]
  /** Picks when the draft has none: none in onboarding (choose individual exercises spec AC2). */
  defaultPicks?: readonly string[]
  /** The first step's Back without a selection made in this visit. */
  defaultBackTo?: string
  /** Where the first step goes back to after the exercises screen (onboarding only). */
  selectionPath?: string
}

const NO_EQUIPMENT: readonly Equipment[] = []
const NO_PICKS: readonly string[] = []

/** Holds the in-progress placement answers for the placement steps. */
export function OnboardingLayout({
  defaultTests = ALL_STEPS,
  defaultTypes = ALL_TYPES,
  defaultEquipment = NO_EQUIPMENT,
  defaultPicks = NO_PICKS,
  defaultBackTo = '/onboarding',
  selectionPath,
}: OnboardingLayoutProps) {
  const [draft, setDraftState] = useState<OnboardingDraft>({})
  const setDraft = useCallback((update: Partial<OnboardingDraft>) => {
    setDraftState((current) => ({ ...current, ...update }))
  }, [])
  const resetDraft = useCallback((next: OnboardingDraft = {}) => setDraftState(next), [])
  const context = useMemo<OnboardingDraftContext>(() => {
    const tests = draft.tests ?? [...defaultTests]
    const exerciseTests = draft.exerciseTests ?? []
    return {
      draft,
      setDraft,
      resetDraft,
      types: draft.types ?? [...defaultTypes],
      equipment: draft.equipment ?? [...defaultEquipment],
      tests,
      picks: draft.picks ?? [...defaultPicks],
      exerciseTests,
      steps: stepPaths(tests, exerciseTests),
      firstBackTo: draft.viaSelection && selectionPath ? selectionPath : defaultBackTo,
    }
  }, [draft, setDraft, resetDraft, defaultTypes, defaultEquipment, defaultPicks, defaultTests, defaultBackTo, selectionPath])
  return <Outlet context={context} />
}
