import { coreFigures } from './core'
import { finisherFigures } from './finishers'
import { legFigures } from './legs'
import { pullFigures } from './pull'
import { pushFigures } from './push'
import { shoulderFigures } from './shoulder'
import type { ExerciseFigureData } from './types'

export type * from './types'
export { FLOOR_Y, HEAD_RADIUS } from './kinematics'

/** Every drawing, keyed by catalog exercise slug. A unit test keeps the keys equal to the catalog's. */
const FIGURES: Record<string, ExerciseFigureData> = {
  ...pushFigures,
  ...shoulderFigures,
  ...legFigures,
  ...pullFigures,
  ...coreFigures,
  ...finisherFigures,
}

/** The drawing for an exercise, or undefined (the figure then renders an empty box: spec AC20). */
export function figureBySlug(slug: string): ExerciseFigureData | undefined {
  return Object.hasOwn(FIGURES, slug) ? FIGURES[slug] : undefined
}

export function figureSlugs(): string[] {
  return Object.keys(FIGURES)
}
