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
  /** The picked exercises (choose individual exercises spec AC3). */
  picks?: string[]
  /** The exercise tests to run after the placement tests, in order (AC7). */
  exerciseTests?: string[]
  /** Onboarding came through `/onboarding/exercises`: the first step goes back there (AC5). */
  viaSelection?: boolean
  pushUps?: number
  squats?: number
  /** Kept when an exercise test follows the plank (choose individual exercises spec AC7). */
  plankSec?: number
  /** Each exercise test's answer so far, by slug (AC8). */
  exerciseResults?: Record<string, number>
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
  /** The draft's picks, or the layout's default (choose individual exercises spec). */
  picks: string[]
  /** The draft's exercise tests; never a default, so a reload on one returns (AC9). */
  exerciseTests: string[]
  /** Every step of this visit as a path segment: the tests, then `test/<slug>`. */
  steps: string[]
  /** Where the first test step's Back goes (AC5). */
  firstBackTo: string
}

export function useOnboardingDraft(): OnboardingDraftContext {
  return useOutletContext<OnboardingDraftContext>()
}
