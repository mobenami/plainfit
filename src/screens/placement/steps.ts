// Moving through the placement test steps that a visit runs (exercise types
// spec AC3-AC6). No React: the step screens call these.

import type { PlacementStep } from '../../domain/exerciseTypes'

/** The next step's path, or null when `step` is the last one (it submits). */
export function nextStepPath(basePath: string, tests: readonly PlacementStep[], step: PlacementStep): string | null {
  const next = tests[tests.indexOf(step) + 1]
  return next ? `${basePath}/${next}` : null
}

/** Back: the previous step, or `firstBackTo` from the first one. */
export function previousStepPath(
  basePath: string,
  tests: readonly PlacementStep[],
  step: PlacementStep,
  firstBackTo: string,
): string {
  const index = tests.indexOf(step)
  const previous = index > 0 ? tests[index - 1] : undefined
  return previous ? `${basePath}/${previous}` : firstBackTo
}

export function isLastStep(tests: readonly PlacementStep[], step: PlacementStep): boolean {
  return tests.at(-1) === step
}

/** The steps before `step` in this visit's tests. */
export function earlierSteps(tests: readonly PlacementStep[], step: PlacementStep): PlacementStep[] {
  const index = tests.indexOf(step)
  return index > 0 ? tests.slice(0, index) : []
}
