import { pose, straightFrom } from './kinematics'
import type { ExerciseFigureData } from './types'

// Jumping jacks are drawn from the front. The rest face right from the side.

const plankTop = straightFrom([24, 70], -20)
const squatDown = { hip: [48, 61] as const, torso: -14 }

export const finisherFigures: Record<string, ExerciseFigureData> = {
  jumping_jacks: {
    view: 'front',
    still: 1,
    dwell: [0.15, 0.15],
    durationSec: 1.2,
    poses: [
      pose({ hip: [60, 45], torso: -90, nearArm: { angles: [72, 80] }, farArm: { angles: [108, 100] }, nearLeg: { angles: [84, 88] }, farLeg: { angles: [96, 92] }, nearToe: 0, farToe: 180 }),
      pose({ hip: [60, 46], torso: -90, nearArm: { angles: [-40, -70] }, farArm: { angles: [-140, -110] }, nearLeg: { angles: [68, 72] }, farLeg: { angles: [112, 108] }, nearToe: 0, farToe: 180 }),
    ],
  },
  mountain_climbers: {
    still: 0,
    dwell: [0.1, 0.1],
    durationSec: 1.2,
    poses: [
      pose({ ...plankTop, nearArm: { to: [74, 74], bend: 1 }, nearLeg: { to: [60, 66], bend: -1 }, farLeg: { to: [24, 70], bend: 1 }, nearToe: 70, farToe: 65 }),
      pose({ ...plankTop, nearArm: { to: [74, 74], bend: 1 }, nearLeg: { to: [24, 70], bend: 1 }, farLeg: { to: [60, 66], bend: -1 }, nearToe: 65, farToe: 70 }),
    ],
  },
  half_burpee: {
    still: 1,
    poses: [
      pose({ ...squatDown, nearArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [56, 71], bend: -1 }, nearToe: 25 }),
      pose({ ...plankTop, nearArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [24, 70], bend: 1 }, nearToe: 65 }),
    ],
  },
  burpee: {
    still: 0,
    dwell: [0.15, 0.2, 0.2, 0.2],
    durationSec: 3.2,
    poses: [
      // Jump with the arms overhead.
      pose({ hip: [60, 44], torso: -90, nearArm: { angles: [-50, -65] }, nearLeg: { to: [60, 70], bend: -1 }, nearToe: 60 }),
      pose({ ...squatDown, nearArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [56, 71], bend: -1 }, nearToe: 25 }),
      pose({ ...plankTop, nearArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [24, 70], bend: 1 }, nearToe: 65 }),
      pose({ ...squatDown, nearArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [56, 71], bend: -1 }, nearToe: 25 }),
    ],
  },
}
