import type { ExerciseFigureData, Point, Pose } from './types'

/** Drawing order: far limbs first so the near side and torso sit on top. */
export const PARTS = ['farLeg', 'farArm', 'torso', 'nearLeg', 'nearArm'] as const
export type Part = (typeof PARTS)[number]

const DEFAULT_DWELL = 0.3
const SECONDS_PER_POSE = 1.1
/** Ease in and out for moves; linear while holding a pose (the values don't change). */
const MOVE_SPLINE = '0.42 0 0.58 1'
const HOLD_SPLINE = '0 0 1 1'

function format(point: Point): string {
  return `${Math.round(point[0] * 10) / 10},${Math.round(point[1] * 10) / 10}`
}

/** The SVG `points` of one body part. */
export function partPoints(pose: Pose, part: Part): string {
  const joints: Record<Part, Point[]> = {
    farLeg: [pose.hip, pose.farKnee, pose.farFoot, pose.farToe],
    farArm: [pose.neck, pose.farElbow, pose.farHand],
    torso: [pose.hip, pose.neck],
    nearLeg: [pose.hip, pose.nearKnee, pose.nearFoot, pose.nearToe],
    nearArm: [pose.neck, pose.nearElbow, pose.nearHand],
  }
  return joints[part].map(format).join(' ')
}

export function pointsAttr(points: readonly Point[]): string {
  return points.map(format).join(' ')
}

export function round(value: number): number {
  return Math.round(value * 10) / 10
}

export interface Timeline {
  /** Poses at each key time: hold the first pose, move to the second, ..., move back to the first. */
  frames: Pose[]
  keyTimes: string
  keySplines: string
  dur: string
}

/** SMIL timing for looping through a figure's poses, holding each for its dwell. */
export function timeline(data: ExerciseFigureData): Timeline {
  const { poses } = data
  const frames: Pose[] = []
  const durations: number[] = []
  const splines: string[] = []
  poses.forEach((pose, index) => {
    frames.push(pose, pose)
    durations.push(Math.max(data.dwell?.[index] ?? DEFAULT_DWELL, 0.01), 1)
    splines.push(HOLD_SPLINE, MOVE_SPLINE)
  })
  // Close the loop on the first pose.
  const [first] = poses
  if (first) frames.push(first)
  const total = durations.reduce((sum, value) => sum + value, 0)
  let elapsed = 0
  const times = [0]
  for (const duration of durations) {
    elapsed += duration
    times.push(elapsed / total)
  }
  return {
    frames,
    keyTimes: times.map((time) => String(Math.round(time * 10000) / 10000)).join(';'),
    keySplines: splines.join(';'),
    dur: `${data.durationSec ?? poses.length * SECONDS_PER_POSE}s`,
  }
}
