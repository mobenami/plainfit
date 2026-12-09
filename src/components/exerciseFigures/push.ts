import { pose, straightFrom } from './kinematics'
import type { ExerciseFigureData, FigureProp } from './types'

// Side view, facing right. Floor at y = 74. Arms bend with the elbow pointing
// back toward the feet (bend 1); straight legs reach for the ankle (bend -1).

const wall: FigureProp = { kind: 'polyline', points: [[92, 12], [92, 74]] }
const lowBench: FigureProp = { kind: 'polyline', points: [[84, 74], [84, 60], [110, 60], [110, 74]] }
const highBench: FigureProp = { kind: 'polyline', points: [[6, 74], [6, 52], [32, 52], [32, 74]] }

export const pushFigures: Record<string, ExerciseFigureData> = {
  wall_push_up: {
    props: [wall],
    still: 0,
    poses: [
      pose({ ...straightFrom([52, 72], -68), nearArm: { to: [91, 28], bend: 1 }, nearLeg: { to: [52, 72], bend: -1 }, nearToe: 10 }),
      pose({ ...straightFrom([52, 72], -57), nearArm: { to: [91, 28], bend: 1 }, nearLeg: { to: [52, 72], bend: -1 }, nearToe: 25 }),
    ],
  },
  incline_push_up: {
    props: [lowBench],
    still: 0,
    poses: [
      pose({ ...straightFrom([50, 71], -40), nearArm: { to: [90, 60], bend: 1 }, nearLeg: { to: [50, 71], bend: -1 }, nearToe: 40 }),
      pose({ ...straightFrom([50, 71], -27), nearArm: { to: [90, 60], bend: 1 }, nearLeg: { to: [50, 71], bend: -1 }, nearToe: 50 }),
    ],
  },
  knee_push_up: {
    still: 0,
    poses: [
      pose({ hip: [50.5, 63.5], torso: -32, nearArm: { to: [82, 74], bend: 1 }, nearLeg: { angles: [148, 200] }, nearToe: 200 }),
      pose({ hip: [50.5, 69], torso: -12, nearArm: { to: [82, 74], bend: 1 }, nearLeg: { angles: [168, 200] }, nearToe: 200 }),
    ],
  },
  push_up: {
    still: 0,
    poses: [
      pose({ ...straightFrom([26, 70], -21), nearArm: { to: [75, 74], bend: 1 }, nearLeg: { to: [26, 70], bend: -1 }, nearToe: 65 }),
      pose({ ...straightFrom([26, 70], -6), nearArm: { to: [75, 74], bend: 1 }, nearLeg: { to: [26, 70], bend: -1 }, nearToe: 75 }),
    ],
  },
  decline_push_up: {
    props: [highBench],
    still: 0,
    poses: [
      pose({ ...straightFrom([26, 49], 4), nearArm: { to: [77, 74], bend: 1 }, nearLeg: { to: [26, 49], bend: -1 }, nearToe: 100 }),
      pose({ ...straightFrom([26, 49], 16), nearArm: { to: [77, 74], bend: 1 }, nearLeg: { to: [26, 49], bend: -1 }, nearToe: 105 }),
    ],
  },
  diamond_push_up: {
    // Hands together under the chest: the accent diamond marks where they go.
    props: [{ kind: 'polygon', accent: true, points: [[66, 72], [70, 69], [74, 72], [70, 75]] }],
    still: 0,
    poses: [
      pose({ ...straightFrom([24, 70], -20), nearArm: { to: [70, 72], bend: 1 }, nearLeg: { to: [24, 70], bend: -1 }, nearToe: 65 }),
      pose({ ...straightFrom([24, 70], -7), nearArm: { to: [70, 72], bend: 1 }, nearLeg: { to: [24, 70], bend: -1 }, nearToe: 75 }),
    ],
  },
  archer_push_up: {
    // The far arm stays straight, reaching wide; the body lowers toward the near hand.
    still: 1,
    poses: [
      pose({ ...straightFrom([22, 70], -20), nearArm: { to: [70, 74], bend: 1 }, farArm: { to: [90, 74], bend: 1 }, nearLeg: { to: [22, 70], bend: -1 }, nearToe: 65 }),
      pose({ ...straightFrom([22, 70], -7), nearArm: { to: [70, 74], bend: 1 }, farArm: { to: [90, 74], bend: -1 }, nearLeg: { to: [22, 70], bend: -1 }, nearToe: 75 }),
    ],
  },
}
