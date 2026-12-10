import { pose } from './kinematics'
import type { ExerciseFigureData } from './types'

// Prone exercises lie face down with the head to the right. Prone YTW is drawn
// from above on a mat, so the arm shapes read as the letters.

const mat = { kind: 'polygon' as const, points: [[44, 4], [76, 4], [76, 78], [44, 78]] as const }

// Bar exercises (pull-up bar spec AC3) hang from a bar near the top of the
// frame, facing right, knees bent behind so the feet stay off the floor.
const bar = { kind: 'polyline' as const, points: [[36, 10], [90, 10]] as const }
const hangingLegs = { angles: [100, 140] as const }
const tuckedLegs = { angles: [110, 150] as const }
/** Straight arms, shoulders relaxed: the bottom of every bar exercise. */
const deadHang = pose({ hip: [60, 53], torso: -92, nearArm: { to: [64, 10], bend: 1 }, nearLeg: hangingLegs, nearToe: 140 })
/** Chin over the bar, elbows bent down and forward. */
const chinOver = pose({ hip: [58, 36], torso: -95, nearArm: { to: [62, 10], bend: 1 }, nearLeg: hangingLegs, nearToe: 140 })

export const pullFigures: Record<string, ExerciseFigureData> = {
  superman: {
    still: 1,
    poses: [
      pose({ hip: [50, 69.5], torso: 0, nearArm: { angles: [0, 0] }, nearLeg: { angles: [180, 180] }, nearToe: 180 }),
      pose({ hip: [50, 69.5], torso: -14, head: -18, nearArm: { angles: [-20, -20] }, nearLeg: { angles: [194, 194] }, nearToe: 194 }),
    ],
  },
  reverse_snow_angel: {
    // From the side the arms sweep from the hips to overhead, low above the floor.
    still: 1,
    poses: [
      pose({ hip: [48, 69.5], torso: -8, head: -12, nearArm: { angles: [188, 192] }, nearLeg: { angles: [180, 180] }, nearToe: 180 }),
      pose({ hip: [48, 69.5], torso: -8, head: -12, nearArm: { angles: [-22, -22] }, nearLeg: { angles: [180, 180] }, nearToe: 180 }),
    ],
  },
  prone_ytw: {
    view: 'front',
    floor: false,
    props: [mat],
    still: 0,
    dwell: [0.6, 0.6, 0.6],
    poses: [
      // Y
      pose({ hip: [60, 44], torso: -90, nearArm: { angles: [-55, -55] }, farArm: { angles: [-125, -125] }, nearLeg: { angles: [80, 90] }, farLeg: { angles: [100, 90] }, nearToe: 90, farToe: 90 }),
      // T
      pose({ hip: [60, 44], torso: -90, nearArm: { angles: [0, 0] }, farArm: { angles: [180, 180] }, nearLeg: { angles: [80, 90] }, farLeg: { angles: [100, 90] }, nearToe: 90, farToe: 90 }),
      // W
      pose({ hip: [60, 44], torso: -90, nearArm: { angles: [35, -50] }, farArm: { angles: [145, -130] }, nearLeg: { angles: [80, 90] }, farLeg: { angles: [100, 90] }, nearToe: 90, farToe: 90 }),
    ],
  },
  towel_door_row: {
    props: [{ kind: 'polyline', points: [[97, 8], [97, 74]] }, { kind: 'polyline', points: [[97, 44], [93, 44]] }],
    strap: [93, 44],
    still: 0,
    poses: [
      pose({ hip: [72.4, 45.7], torso: -110, nearArm: { to: [86, 41], bend: 1 }, nearLeg: { to: [82, 72], bend: -1 }, nearToe: 0 }),
      pose({ hip: [77, 44.5], torso: -98, nearArm: { to: [80, 33], bend: 1 }, nearLeg: { to: [82, 72], bend: -1 }, nearToe: 0 }),
    ],
  },
  table_inverted_row: {
    props: [{ kind: 'polyline', points: [[56, 37], [116, 37]] }, { kind: 'polyline', points: [[112, 37], [112, 74]] }],
    still: 0,
    poses: [
      pose({ hip: [45, 64.5], torso: -15, nearArm: { to: [58, 38], bend: -1 }, nearLeg: { to: [18, 71], bend: -1 }, nearToe: -80 }),
      pose({ hip: [43.9, 62.9], torso: -24, head: -10, nearArm: { to: [58, 38], bend: -1 }, nearLeg: { to: [18, 71], bend: -1 }, nearToe: -70 }),
    ],
  },
  scapular_pull_up: {
    // Arms stay almost straight; the shoulders pull down and lift the body a little.
    floor: false,
    props: [bar],
    still: 1,
    poses: [
      deadHang,
      pose({ hip: [60, 50], torso: -92, nearArm: { to: [64, 10], bend: 1 }, nearLeg: hangingLegs, nearToe: 140 }),
    ],
  },
  negative_pull_up: {
    // Starts at the top (jumped up, knees tucked) and lowers slowly.
    floor: false,
    props: [bar],
    still: 0,
    dwell: [0.3, 0.6],
    durationSec: 4,
    poses: [
      pose({ hip: [58, 36], torso: -95, nearArm: { to: [62, 10], bend: 1 }, nearLeg: tuckedLegs, nearToe: 150 }),
      deadHang,
    ],
  },
  pull_up: {
    floor: false,
    props: [bar],
    still: 1,
    poses: [deadHang, chinOver],
  },
}
