// The language-specific text the domain builds (units, day labels, dates, the
// retest's test list). Implemented per language in src/i18n/formats.ts, so the
// domain stays pure and holds no translated copy.

import type { Measure } from '../data/catalog/types'
import type { PlacementStep } from './exerciseTypes'

export interface TextFormats {
  /** "reps", "reps each side", "s" or "s each side". */
  unit(measure: Measure, perSide: boolean): string
  /** How a day code is shown: "A" in English, "א׳" in Hebrew. */
  dayCode(code: string): string
  /** "Workout A: Push, legs and hips". */
  workoutLabel(dayCode: string, dayName: string): string
  /** "Dec 1", or "Dec 30, 2025" outside the current year. Local time. */
  workoutDate(date: Date, now: Date): string
  /** "push-ups, squats in 60 seconds and a plank hold" for the given tests, in test order. */
  testList(steps: readonly PlacementStep[]): string
}
