/** A point in the figure's `0 0 120 80` viewBox (y grows downward, as in SVG). */
export type Point = readonly [x: number, y: number]

/**
 * One key position of a stick figure. "Near" limbs face the viewer and are
 * drawn in the text color; "far" limbs are behind and drawn muted (in a front
 * view both sides use the text color). `foot` is the ankle; `toe` ends the foot.
 */
export interface Pose {
  head: Point
  neck: Point
  hip: Point
  nearElbow: Point
  nearHand: Point
  farElbow: Point
  farHand: Point
  nearKnee: Point
  nearFoot: Point
  nearToe: Point
  farKnee: Point
  farFoot: Point
  farToe: Point
}

/** Static scenery (wall, chair, bench, door, table, mat) drawn behind the figure. */
export interface FigureProp {
  kind: 'polyline' | 'polygon'
  points: readonly Point[]
  /** Accent color for a highlight (for example the diamond hand position). */
  accent?: boolean
}

export interface ExerciseFigureData {
  /** Two to four key positions, played in order and looped. */
  poses: readonly Pose[]
  /** Index into `poses` of the main position: thumbnails and reduced motion show it. */
  still: number
  /** Relative time spent holding each pose before moving on (default 0.3; a move takes 1). */
  dwell?: readonly number[]
  /** Length of one loop in seconds (default 1.1 s per pose). */
  durationSec?: number
  props?: readonly FigureProp[]
  /** A line from this fixed point to the near hand (the towel in a door row). */
  strap?: Point
  /** 'front' or top-down views draw both sides in the text color. Default 'side'. */
  view?: 'side' | 'front'
  /** Draw the floor line (default true; off for a top-down view on a mat). */
  floor?: boolean
}
