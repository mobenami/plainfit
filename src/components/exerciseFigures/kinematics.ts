import type { Point, Pose } from './types'

/** Bone lengths in viewBox units, shared by every figure so all poses keep proportions. */
export const BONES = {
  torso: 22,
  neckToHead: 6.5,
  upperArm: 11,
  forearm: 10,
  thigh: 15,
  shin: 14,
  foot: 5,
} as const

export const HEAD_RADIUS = 4.5
export const FLOOR_Y = 74

/** A limb by absolute angles in degrees (0 = right, 90 = down), or reaching for a target. */
export type Limb =
  | { angles: readonly [upper: number, lower: number] }
  | {
      to: Point
      /** Which way the joint bends: -1 or 1 (flip it if the elbow or knee points the wrong way). */
      bend: -1 | 1
    }

export interface PoseSpec {
  hip: Point
  /** Direction from the hip to the neck, in degrees. */
  torso: number
  /** Direction from the neck to the head; defaults to the torso's. */
  head?: number
  nearArm: Limb
  farArm?: Limb
  nearLeg: Limb
  farLeg?: Limb
  /** Direction from the ankle to the toe; default 0 (pointing right). */
  nearToe?: number
  farToe?: number
}

const RAD = Math.PI / 180

export function along(from: Point, length: number, angle: number): Point {
  return [from[0] + length * Math.cos(angle * RAD), from[1] + length * Math.sin(angle * RAD)]
}

function angleTo(from: Point, to: Point): number {
  return Math.atan2(to[1] - from[1], to[0] - from[0]) / RAD
}

/**
 * Two-bone reach from `root` toward `limb.to`. A target out of reach is
 * clamped to the nearest reachable point, so bone lengths never change.
 */
export function solveLimb(root: Point, limb: Limb, upper: number, lower: number): [Point, Point] {
  if ('angles' in limb) {
    const joint = along(root, upper, limb.angles[0])
    return [joint, along(joint, lower, limb.angles[1])]
  }
  const direction = angleTo(root, limb.to)
  const raw = Math.hypot(limb.to[0] - root[0], limb.to[1] - root[1])
  const distance = Math.min(Math.max(raw, Math.abs(upper - lower) + 0.01), upper + lower - 0.01)
  const cosine = (upper * upper + distance * distance - lower * lower) / (2 * upper * distance)
  const bendAngle = Math.acos(Math.min(1, Math.max(-1, cosine))) / RAD
  const joint = along(root, upper, direction + limb.bend * bendAngle)
  const end = along(root, distance, direction)
  return [joint, along(joint, lower, angleTo(joint, end))]
}

/** Builds a pose from angles and targets (forward and two-bone inverse kinematics). */
export function pose(spec: PoseSpec): Pose {
  const neck = along(spec.hip, BONES.torso, spec.torso)
  const head = along(neck, BONES.neckToHead, spec.head ?? spec.torso)
  const [nearElbow, nearHand] = solveLimb(neck, spec.nearArm, BONES.upperArm, BONES.forearm)
  const [farElbow, farHand] = solveLimb(neck, spec.farArm ?? spec.nearArm, BONES.upperArm, BONES.forearm)
  const [nearKnee, nearFoot] = solveLimb(spec.hip, spec.nearLeg, BONES.thigh, BONES.shin)
  const [farKnee, farFoot] = solveLimb(spec.hip, spec.farLeg ?? spec.nearLeg, BONES.thigh, BONES.shin)
  const nearToe = along(nearFoot, BONES.foot, spec.nearToe ?? 0)
  const farToe = along(farFoot, BONES.foot, spec.farToe ?? spec.nearToe ?? 0)
  return {
    head,
    neck,
    hip: spec.hip,
    nearElbow,
    nearHand,
    farElbow,
    farHand,
    nearKnee,
    nearFoot,
    nearToe,
    farKnee,
    farFoot,
    farToe,
  }
}

/** Hip and torso angle for a straight body from the ankle (`foot`), leaning at `angle`. */
export function straightFrom(foot: Point, angle: number): { hip: Point; torso: number } {
  return { hip: along(foot, BONES.thigh + BONES.shin, angle), torso: angle }
}
