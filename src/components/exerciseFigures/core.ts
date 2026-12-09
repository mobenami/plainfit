import { pose } from './kinematics'
import type { ExerciseFigureData } from './types'

// Planks face right, propped on the forearms (upper arm down, forearm forward).
// Lying core exercises have the head to the left. Side planks are drawn from
// the front, so both sides use the text color and the top arm reaches up.

/** Holds animate from a setup position into the hold, then stay on the hold. */
const HOLD_DWELL = [0.3, 2.5] as const

export const coreFigures: Record<string, ExerciseFigureData> = {
  knee_plank: {
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [46, 56], torso: 5, nearArm: { angles: [90, 0] }, nearLeg: { angles: [118, 192] }, nearToe: 192 }),
      pose({ hip: [51, 66], torso: -14, nearArm: { angles: [90, 0] }, nearLeg: { angles: [166, 192] }, nearToe: 192 }),
    ],
  },
  plank: {
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [48, 52], torso: 25, nearArm: { angles: [90, 0] }, nearLeg: { to: [24, 70], bend: 1 }, nearToe: 65 }),
      pose({ hip: [51.5, 64], torso: -8, nearArm: { angles: [90, 0] }, nearLeg: { to: [24, 70], bend: 1 }, nearToe: 65 }),
    ],
  },
  plank_shoulder_tap: {
    still: 1,
    poses: [
      pose({ hip: [51.5, 60.5], torso: -20, nearArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [25, 70], bend: 1 }, nearToe: 65 }),
      pose({ hip: [51.5, 60.5], torso: -20, nearArm: { angles: [60, -150] }, farArm: { to: [72, 74], bend: 1 }, nearLeg: { to: [25, 70], bend: 1 }, nearToe: 65 }),
    ],
  },
  long_lever_plank: {
    // Elbows forward of the shoulders.
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [47, 54], torso: 22, nearArm: { angles: [60, 0] }, nearLeg: { to: [22, 70], bend: 1 }, nearToe: 65 }),
      pose({ hip: [51, 66], torso: -6, nearArm: { angles: [50, 0] }, nearLeg: { to: [22, 70], bend: 1 }, nearToe: 65 }),
    ],
  },
  dead_bug: {
    // Opposite arm and leg lower toward the floor, one pair at a time.
    still: 0,
    dwell: [0.3, 0.3, 0.3, 0.3],
    poses: [
      pose({ hip: [56, 69.5], torso: 180, nearArm: { angles: [-90, -90] }, nearLeg: { angles: [-90, 0] }, nearToe: -60 }),
      pose({ hip: [56, 69.5], torso: 180, nearArm: { angles: [192, 190] }, farArm: { angles: [-90, -90] }, nearLeg: { angles: [-90, 0] }, farLeg: { angles: [-12, -8] }, nearToe: -60, farToe: -40 }),
      pose({ hip: [56, 69.5], torso: 180, nearArm: { angles: [-90, -90] }, nearLeg: { angles: [-90, 0] }, nearToe: -60 }),
      pose({ hip: [56, 69.5], torso: 180, nearArm: { angles: [-90, -90] }, farArm: { angles: [192, 190] }, nearLeg: { angles: [-12, -8] }, farLeg: { angles: [-90, 0] }, nearToe: -40, farToe: -60 }),
    ],
  },
  tuck_hollow_hold: {
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [56, 69.5], torso: 180, nearArm: { angles: [3, 0] }, nearLeg: { to: [70, 72], bend: -1 } }),
      pose({ hip: [56, 69.5], torso: 205, nearArm: { angles: [-8, -5] }, nearLeg: { angles: [-75, 0] }, nearToe: -60 }),
    ],
  },
  hollow_hold: {
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [56, 69.5], torso: 180, nearArm: { angles: [180, 180] }, nearLeg: { angles: [0, 0] }, nearToe: -60 }),
      pose({ hip: [56, 69.5], torso: 200, nearArm: { angles: [195, 195] }, nearLeg: { angles: [-12, -12] }, nearToe: -70 }),
    ],
  },
  knee_side_plank: {
    view: 'front',
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [51, 69.5], torso: -24, nearArm: { angles: [156, 156] }, farArm: { angles: [90, 20] }, nearLeg: { angles: [180, 200] }, nearToe: 200 }),
      pose({ hip: [51, 64.5], torso: -10, nearArm: { angles: [-90, -90] }, farArm: { angles: [90, 20] }, nearLeg: { angles: [168, 200] }, nearToe: 200 }),
    ],
  },
  side_plank: {
    view: 'front',
    still: 1,
    dwell: HOLD_DWELL,
    poses: [
      pose({ hip: [48, 69.5], torso: -24, nearArm: { angles: [156, 156] }, farArm: { angles: [90, 20] }, nearLeg: { angles: [178, 178] }, nearToe: 120 }),
      pose({ hip: [50, 64.5], torso: -10, nearArm: { angles: [-90, -90] }, farArm: { angles: [90, 20] }, nearLeg: { to: [23, 71], bend: 1 }, nearToe: 120 }),
    ],
  },
}
