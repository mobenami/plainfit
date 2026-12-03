import { useOutletContext } from 'react-router'

/** Answers given so far in this visit. Kept in memory only (spec AC8). */
export interface OnboardingDraft {
  pushUps?: number
  squats?: number
}

export interface OnboardingDraftContext {
  draft: OnboardingDraft
  setDraft: (update: Partial<OnboardingDraft>) => void
}

export function useOnboardingDraft(): OnboardingDraftContext {
  return useOutletContext<OnboardingDraftContext>()
}
