// Moving through the steps that a visit runs (exercise types spec AC3-AC6;
// choose individual exercises spec AC7): the placement tests, then one
// exercise test per picked exercise. A step is its path segment under the
// base path (`push-ups`, `test/knee_push_up`). No React: the screens call these.

import type { PlacementStep } from '../../domain/exerciseTypes'

/** An exercise test's path segment. */
export function exerciseTestStep(slug: string): string {
  return `test/${slug}`
}

/** Every step of a visit, in order. */
export function stepPaths(tests: readonly PlacementStep[], exerciseTests: readonly string[]): string[] {
  return [...tests, ...exerciseTests.map(exerciseTestStep)]
}

/** The next step's path, or null when `step` is the last one (it submits). */
export function nextStepPath(basePath: string, steps: readonly string[], step: string): string | null {
  const next = steps[steps.indexOf(step) + 1]
  return next ? `${basePath}/${next}` : null
}

/** Back: the previous step, or `firstBackTo` from the first one. */
export function previousStepPath(
  basePath: string,
  steps: readonly string[],
  step: string,
  firstBackTo: string,
): string {
  const index = steps.indexOf(step)
  const previous = index > 0 ? steps[index - 1] : undefined
  return previous ? `${basePath}/${previous}` : firstBackTo
}

export function isLastStep(steps: readonly string[], step: string): boolean {
  return steps.at(-1) === step
}

/** The steps before `step` in this visit. */
export function earlierSteps(steps: readonly string[], step: string): string[] {
  const index = steps.indexOf(step)
  return index > 0 ? steps.slice(0, index) : []
}
