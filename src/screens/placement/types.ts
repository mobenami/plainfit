import type { Messages } from '../../i18n/messages'

/** Props shared by the three placement-test steps (retest spec AC4, exercise types plan decision 7). */
export interface PlacementStepProps {
  /** Where the test runs: onboarding, the retest or `/exercises`. */
  basePath?: string
  /** The last step's submit: "See my program", "See my results" or "Save" (a message key). */
  submitLabel?: keyof Messages['placement']['submit']
  /** The save error shown on the step that submitted (a message key). */
  saveError?: keyof Messages['placement']['saveError']
}
