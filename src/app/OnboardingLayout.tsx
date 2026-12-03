import { useCallback, useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import type { OnboardingDraft, OnboardingDraftContext } from './useOnboardingDraft'

/** Holds the in-progress placement answers for the onboarding steps. */
export function OnboardingLayout() {
  const [draft, setDraftState] = useState<OnboardingDraft>({})
  const setDraft = useCallback((update: Partial<OnboardingDraft>) => {
    setDraftState((current) => ({ ...current, ...update }))
  }, [])
  const context = useMemo<OnboardingDraftContext>(() => ({ draft, setDraft }), [draft, setDraft])
  return <Outlet context={context} />
}
