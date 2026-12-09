import { pose } from './kinematics'
import type { ExerciseFigureData, FigureProp } from './types'

// Side view, facing right. Knees bend forward (bend -1). Squat chain, hinge
// (glute bridges, lying with the head to the left) and calves.

const chairBack: FigureProp = { kind: 'polyline', points: [[73, 32], [73, 74], [73, 56], [95, 56], [95, 74]] }
const post: FigureProp = { kind: 'polyline', points: [[95, 10], [95, 74]] }
const rearBench: FigureProp = { kind: 'polyline', points: [[8, 74], [8, 56], [32, 56], [32, 74]] }
const backBench: FigureProp = { kind: 'polyline', points: [[6, 74], [6, 56], [30, 56], [30, 74]] }
const wall: FigureProp = { kind: 'polyline', points: [[82, 12], [82, 74]] }

/** Hands resting on the hips. */
const onHips = (hip: readonly [number, number]) => ({ to: [hip[0] + 3, hip[1] - 3] as const, bend: 1 as const })

export const legFigures: Record<string, ExerciseFigureData> = {
  chair_assisted_squat: {
    props: [chairBack],
    still: 1,
    poses: [
      pose({ hip: [56, 45], torso: -90, nearArm: { to: [72, 36], bend: 1 }, nearLeg: { to: [56, 72], bend: -1 }, nearToe: 0 }),
      pose({ hip: [45, 58], torso: -68, nearArm: { to: [72, 38], bend: 1 }, nearLeg: { to: [56, 72], bend: -1 }, nearToe: 0 }),
    ],
  },
  bodyweight_squat: {
    still: 1,
    poses: [
      pose({ hip: [58, 45], torso: -90, nearArm: { angles: [80, 80] }, nearLeg: { to: [60, 72], bend: -1 } }),
      pose({ hip: [47, 59], torso: -58, nearArm: { angles: [0, 0] }, nearLeg: { to: [60, 72], bend: -1 } }),
    ],
  },
  split_squat: {
    still: 1,
    poses: [
      pose({ hip: [60, 49], torso: -90, nearArm: onHips([60, 49]), nearLeg: { to: [76, 72], bend: -1 }, farLeg: { to: [44, 70], bend: -1 }, farToe: 60 }),
      pose({ hip: [59, 61], torso: -90, nearArm: onHips([59, 61]), nearLeg: { to: [76, 72], bend: -1 }, farLeg: { to: [44, 70], bend: -1 }, farToe: 60 }),
    ],
  },
  bulgarian_split_squat: {
    props: [rearBench],
    still: 1,
    poses: [
      pose({ hip: [56, 50], torso: -88, nearArm: onHips([56, 50]), nearLeg: { to: [72, 72], bend: -1 }, farLeg: { to: [28, 53], bend: -1 }, farToe: 190 }),
      pose({ hip: [52, 61], torso: -80, nearArm: onHips([52, 61]), nearLeg: { to: [72, 72], bend: -1 }, farLeg: { to: [28, 53], bend: -1 }, farToe: 190 }),
    ],
  },
  assisted_pistol_squat: {
    props: [post],
    still: 1,
    poses: [
      pose({ hip: [74, 45], torso: -90, nearArm: { to: [94, 30], bend: 1 }, nearLeg: { to: [74, 72], bend: -1 }, farLeg: { angles: [75, 80] }, farToe: -20 }),
      pose({ hip: [63, 62], torso: -62, nearArm: { to: [94, 44], bend: 1 }, nearLeg: { to: [74, 72], bend: -1 }, farLeg: { angles: [-15, 15] }, farToe: -60 }),
    ],
  },
  glute_bridge: {
    still: 1,
    poses: [
      pose({ hip: [50, 69.5], torso: 180, nearArm: { angles: [5, 0] }, nearLeg: { to: [66, 72], bend: -1 } }),
      pose({ hip: [44.9, 55.9], torso: 140, head: 180, nearArm: { to: [48, 71], bend: 1 }, nearLeg: { to: [66, 72], bend: -1 } }),
    ],
  },
  single_leg_glute_bridge: {
    still: 1,
    poses: [
      pose({ hip: [50, 69.5], torso: 180, nearArm: { angles: [5, 0] }, nearLeg: { angles: [-40, -40] }, farLeg: { to: [66, 72], bend: -1 }, nearToe: -50 }),
      pose({ hip: [44.9, 55.9], torso: 140, head: 180, nearArm: { to: [48, 71], bend: 1 }, nearLeg: { angles: [-40, -40] }, farLeg: { to: [66, 72], bend: -1 }, nearToe: -50 }),
    ],
  },
  elevated_single_leg_hip_thrust: {
    props: [backBench],
    still: 1,
    poses: [
      pose({ hip: [45.7, 68], torso: -144, head: 180, nearArm: { to: [26, 56], bend: 1 }, nearLeg: { angles: [-60, 30] }, farLeg: { to: [68, 72], bend: -1 }, nearToe: -40 }),
      pose({ hip: [50, 52], torso: 180, nearArm: { to: [26, 56], bend: 1 }, nearLeg: { angles: [-60, 30] }, farLeg: { to: [68, 72], bend: -1 }, nearToe: -40 }),
    ],
  },
  calf_raise: {
    props: [wall],
    still: 1,
    poses: [
      pose({ hip: [60, 44.5], torso: -90, nearArm: { to: [79, 28], bend: 1 }, nearLeg: { to: [60, 72], bend: -1 }, nearToe: 22 }),
      pose({ hip: [60.5, 41], torso: -90, nearArm: { to: [79, 26], bend: 1 }, nearLeg: { to: [61, 69], bend: -1 }, nearToe: 75 }),
    ],
  },
  single_leg_calf_raise: {
    props: [wall],
    still: 1,
    poses: [
      pose({ hip: [60, 44.5], torso: -90, nearArm: { to: [79, 28], bend: 1 }, nearLeg: { to: [60, 72], bend: -1 }, farLeg: { angles: [95, 160] }, nearToe: 22, farToe: 100 }),
      pose({ hip: [60.5, 41], torso: -90, nearArm: { to: [79, 26], bend: 1 }, nearLeg: { to: [61, 69], bend: -1 }, farLeg: { angles: [95, 160] }, nearToe: 75, farToe: 100 }),
    ],
  },
}
