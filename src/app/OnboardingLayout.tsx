import { useCallback, useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import { ALL_STEPS, ALL_TYPES, type ExerciseType, type PlacementStep } from '../domain/exerciseTypes'
import type { Equipment } from '../data/catalog/types'
import type { OnboardingDraft, OnboardingDraftContext } from './useOnboardingDraft'

interface OnboardingLayoutProps {
  /** Tests when the draft has none (exercise types plan, decision 7). */
  defaultTests?: readonly PlacementStep[]
  /** Types when the draft has none. */
  defaultTypes?: readonly ExerciseType[]
  /** Equipment when the draft has none: none in onboarding (pull-up bar spec AC6). */
  defaultEquipment?: readonly Equipment[]
  /** The first step's Back without a selection made in this visit. */
  defaultBackTo?: string
  /** Where the first step goes back to after the exercises screen (onboarding only). */
  selectionPath?: string
}

const NO_EQUIPMENT: readonly Equipment[] = []

/** Holds the in-progress placement answers for the placement steps. */
export function OnboardingLayout({
  defaultTests = ALL_STEPS,
  defaultTypes = ALL_TYPES,
  defaultEquipment = NO_EQUIPMENT,
  defaultBackTo = '/onboarding',
  selectionPath,
}: OnboardingLayoutProps) {
  const [draft, setDraftState] = useState<OnboardingDraft>({})
  const setDraft = useCallback((update: Partial<OnboardingDraft>) => {
    setDraftState((current) => ({ ...current, ...update }))
  }, [])
  const resetDraft = useCallback((next: OnboardingDraft = {}) => setDraftState(next), [])
  const context = useMemo<OnboardingDraftContext>(
    () => ({
      draft,
      setDraft,
      resetDraft,
      types: draft.types ?? [...defaultTypes],
      equipment: draft.equipment ?? [...defaultEquipment],
      tests: draft.tests ?? [...defaultTests],
      firstBackTo: draft.viaSelection && selectionPath ? selectionPath : defaultBackTo,
    }),
    [draft, setDraft, resetDraft, defaultTypes, defaultEquipment, defaultTests, defaultBackTo, selectionPath],
  )
  return <Outlet context={context} />
}
