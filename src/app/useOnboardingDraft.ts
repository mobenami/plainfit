import { useOutletContext } from 'react-router'
import type { Equipment } from '../data/catalog/types'
import type { ExerciseType, PlacementStep } from '../domain/exerciseTypes'

/** Answers given so far in this visit. Kept in memory only (spec AC8). */
export interface OnboardingDraft {
  /** The types chosen on an exercises screen (exercise types spec AC1, AC15). */
  types?: ExerciseType[]
  /** The equipment chosen on an exercises screen (pull-up bar spec AC5). */
  equipment?: Equipment[]
  /** The test steps to run, in order (AC3, AC17). */
  tests?: PlacementStep[]
  /** Onboarding came through `/onboarding/exercises`: the first step goes back there (AC5). */
  viaSelection?: boolean
  pushUps?: number
  squats?: number
}

export interface OnboardingDraftContext {
  draft: OnboardingDraft
  setDraft: (update: Partial<OnboardingDraft>) => void
  /** Replaces the whole draft (exercise types plan: "Start placement test" resets it). */
  resetDraft: (next?: OnboardingDraft) => void
  /** The draft's types, or the layout's default. */
  types: ExerciseType[]
  /** The draft's equipment, or the layout's default. */
  equipment: Equipment[]
  /** The draft's tests, or the layout's default (AC6). */
  tests: PlacementStep[]
  /** Where the first test step's Back goes (AC5). */
  firstBackTo: string
}

export function useOnboardingDraft(): OnboardingDraftContext {
  return useOutletContext<OnboardingDraftContext>()
}
