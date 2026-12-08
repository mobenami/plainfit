/** Props shared by the three placement-test steps (retest spec AC4, exercise types plan decision 7). */
export interface PlacementStepProps {
  /** Where the test runs: onboarding, the retest or `/exercises`. */
  basePath?: string
  /** The last step's submit: "See my program", "See my results" or "Save". */
  submitLabel?: string
  /** The save error shown on the step that submitted. */
  saveErrorMessage?: string
}

export const RESULTS_SAVE_ERROR = "Couldn't save your results on this device. Try again."
export const EXERCISES_SAVE_ERROR = "Couldn't save your exercises on this device. Try again."
