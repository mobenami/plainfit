import { pose } from './kinematics'
import type { ExerciseFigureData } from './types'

// Side view, facing right: hips high in an inverted V, the head lowers between the hands.

export const shoulderFigures: Record<string, ExerciseFigureData> = {
  pike_push_up: {
    still: 0,
    poses: [
      pose({ hip: [50, 46], torso: 28, head: 65, nearArm: { to: [78, 74], bend: -1 }, nearLeg: { to: [36, 72], bend: 1 }, nearToe: 40 }),
      pose({ hip: [55.9, 49.2], torso: 50, head: 80, nearArm: { to: [78, 74], bend: -1 }, nearLeg: { to: [36, 72], bend: 1 }, nearToe: 40 }),
    ],
  },
  elevated_pike_push_up: {
    props: [{ kind: 'polyline', points: [[12, 74], [12, 54], [38, 54], [38, 74]] }],
    still: 0,
    poses: [
      pose({ hip: [56, 41], torso: 48, head: 75, nearArm: { to: [80, 74], bend: -1 }, nearLeg: { to: [30, 52], bend: 1 }, nearToe: 80 }),
      pose({ hip: [58.6, 45.5], torso: 55, head: 85, nearArm: { to: [80, 74], bend: -1 }, nearLeg: { to: [30, 52], bend: 1 }, nearToe: 80 }),
    ],
  },
}
