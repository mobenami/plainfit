import { describe, expect, it } from 'vitest'
import { catalog } from '../../data/catalog'
import { timeline } from './geometry'
import { BONES, pose, solveLimb } from './kinematics'
import { figureBySlug, figureSlugs } from './index'
import type { Point, Pose } from './types'

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

function bones(p: Pose): Record<string, number> {
  return {
    torso: distance(p.hip, p.neck),
    nearUpperArm: distance(p.neck, p.nearElbow),
    nearForearm: distance(p.nearElbow, p.nearHand),
    farUpperArm: distance(p.neck, p.farElbow),
    farForearm: distance(p.farElbow, p.farHand),
    nearThigh: distance(p.hip, p.nearKnee),
    nearShin: distance(p.nearKnee, p.nearFoot),
    farThigh: distance(p.hip, p.farKnee),
    farShin: distance(p.farKnee, p.farFoot),
  }
}

const figures = figureSlugs().map((slug) => {
  const figure = figureBySlug(slug)
  if (!figure) throw new Error(`No figure for ${slug}`)
  return { slug, figure }
})

describe('exercise figures (exercise illustrations AC1, AC2, AC3)', () => {
  it('has a drawing for every catalog exercise and none for anything else', () => {
    expect(figureSlugs().toSorted()).toEqual(catalog.exercises.map((e) => e.slug).toSorted())
    expect(figureSlugs()).toHaveLength(40)
  })

  it.each(figures)('$slug has 2 to 4 poses and a valid still frame', ({ figure }) => {
    expect(figure.poses.length).toBeGreaterThanOrEqual(2)
    expect(figure.poses.length).toBeLessThanOrEqual(4)
    expect(figure.poses[figure.still]).toBeDefined()
    if (figure.dwell) expect(figure.dwell).toHaveLength(figure.poses.length)
  })

  it.each(figures)('$slug stays inside the 120 × 80 viewBox', ({ figure }) => {
    const points: Point[] = [
      ...figure.poses.flatMap((p) => Object.values(p)),
      ...(figure.props ?? []).flatMap((prop) => prop.points),
      ...(figure.strap ? [figure.strap] : []),
    ]
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(120)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(80)
    }
  })

  it.each(figures)("$slug keeps every bone's length across poses (within 20 %)", ({ figure }) => {
    const lengths = figure.poses.map(bones)
    for (const bone of Object.keys(lengths[0] ?? {})) {
      const values = lengths.map((l) => l[bone] ?? 0)
      expect(Math.max(...values) / Math.min(...values)).toBeLessThanOrEqual(1.2)
    }
  })

  it('draws every exercise differently', () => {
    const drawings = figures.map(({ figure }) => JSON.stringify(figure.poses))
    expect(new Set(drawings).size).toBe(drawings.length)
  })

  it('has no drawing for an unknown slug', () => {
    expect(figureBySlug('nope')).toBeUndefined()
    expect(figureBySlug('toString')).toBeUndefined()
  })
})

describe('kinematics', () => {
  it('reaches a reachable target exactly, with the given bone lengths', () => {
    const [joint, end] = solveLimb([0, 0], { to: [10, 10], bend: 1 }, 11, 10)
    expect(end[0]).toBeCloseTo(10)
    expect(end[1]).toBeCloseTo(10)
    expect(distance([0, 0], joint)).toBeCloseTo(11)
    expect(distance(joint, end)).toBeCloseTo(10)
  })

  it('bends the joint to the other side with the opposite bend', () => {
    const [up] = solveLimb([0, 0], { to: [15, 0], bend: -1 }, 11, 10)
    const [down] = solveLimb([0, 0], { to: [15, 0], bend: 1 }, 11, 10)
    expect(up[1]).toBeLessThan(0)
    expect(down[1]).toBeGreaterThan(0)
  })

  it('clamps an unreachable target, keeping the bone lengths', () => {
    const [joint, end] = solveLimb([0, 0], { to: [100, 0], bend: 1 }, 11, 10)
    expect(distance([0, 0], joint)).toBeCloseTo(11)
    expect(distance(joint, end)).toBeCloseTo(10)
    expect(end[0]).toBeCloseTo(21, 1)
  })

  it('follows absolute angles (0 right, 90 down)', () => {
    const p = pose({ hip: [60, 45], torso: -90, nearArm: { angles: [90, 90] }, nearLeg: { angles: [90, 90] } })
    expect(p.neck[0]).toBeCloseTo(60)
    expect(p.neck[1]).toBeCloseTo(45 - BONES.torso)
    expect(p.nearFoot[1]).toBeCloseTo(45 + BONES.thigh + BONES.shin)
    expect(p.farHand).toEqual(p.nearHand)
  })
})

describe('timeline (exercise illustrations AC13)', () => {
  const figure = figureBySlug('bodyweight_squat')
  if (!figure) throw new Error('No squat figure')

  it('holds each pose, moves to the next and loops back to the first', () => {
    const t = timeline(figure)
    expect(t.frames).toEqual([figure.poses[0], figure.poses[0], figure.poses[1], figure.poses[1], figure.poses[0]])
    expect(t.keyTimes.split(';')).toHaveLength(5)
    expect(t.keySplines.split(';')).toHaveLength(4)
    expect(t.keyTimes.startsWith('0;')).toBe(true)
    expect(t.keyTimes.endsWith(';1')).toBe(true)
    expect(t.dur).toBe('2.2s')
  })

  it('uses the figure duration and dwell when given', () => {
    const t = timeline({ ...figure, durationSec: 3, dwell: [1, 1] })
    expect(t.dur).toBe('3s')
    expect(t.keyTimes).toBe('0;0.25;0.5;0.75;1')
  })
})
