import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from './catalog'
import { PlainFitDb } from './db'
import { saveExerciseTypes } from './exerciseTypesRepository'
import { saveOnboarding } from './onboardingRepository'
import { saveRetest } from './retestRepository'
import {
  endSession,
  getActiveSession,
  getHomeStatus,
  getLatestEndedSession,
  logSet,
  rateAndEnd,
  rateExercise,
  skipAndEnd,
  skipExercise,
  startSession,
  switchToEasier,
} from './workoutRepository'
import { ALL_TYPES } from '../domain/exerciseTypes'
import { assignProgram, type PlacementResults } from '../domain/placement'
import type { Rating } from '../domain/workout'

const opened: PlainFitDb[] = []

function freshDb(name = `test-${crypto.randomUUID()}`) {
  const database = new PlainFitDb(name)
  opened.push(database)
  return database
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.delete()))
})

const P1: PlacementResults = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const ADVANCED: PlacementResults = { pushUpsMax: 30, squats60s: 50, plankSec: 100 }
const assigned = new Date(2026, 11, 1, 8)
const day = (date: number, hour = 9) => new Date(2026, 11, date, hour)

async function onboard(results: PlacementResults) {
  const database = freshDb()
  await saveOnboarding({ results, assignment: assignProgram(results, catalog), now: assigned }, database)
  return database
}

type Overrides = Record<number, { results?: number[]; rating?: Rating }>

/** Plays the next workout: every slot at its target (or the override), rated, then ended. */
async function play(database: PlainFitDb, now: Date, overrides: Overrides = {}) {
  const id = await startSession(now, database)
  const active = await getActiveSession(database)
  if (!active) throw new Error('no session')
  for (const entry of active.session.plan) {
    const results = overrides[entry.position]?.results ?? Array<number>(entry.sets).fill(entry.target)
    for (const [i, result] of results.entries()) {
      await logSet({ sessionId: id, position: entry.position, setNumber: i + 1, result }, now, database)
    }
    await rateExercise(
      { sessionId: id, position: entry.position, rating: overrides[entry.position]?.rating ?? 'good' },
      database,
    )
  }
  await endSession(id, now, database)
  return active.session.plan
}

async function activePlan(database: PlainFitDb) {
  const active = await getActiveSession(database)
  if (!active) throw new Error('no session')
  return active.session
}

const targets = (plan: { exerciseSlug: string; target: number; sets: number }[]) =>
  plan.map((e) => [e.exerciseSlug, e.target, e.sets])

describe('startSession (spec AC2, AC30, AC40)', () => {
  it('fixes the P1 Workout A plan from the placement test', async () => {
    const database = await onboard(P1)
    await startSession(day(1), database)
    const session = await activePlan(database)
    expect(session).toMatchObject({ programSlug: 'beginner_3x', dayCode: 'A', status: 'active' })
    expect(targets(session.plan)).toEqual([
      ['bodyweight_squat', 9, 2],
      ['knee_push_up', 6, 2],
      ['glute_bridge', 10, 2],
      ['superman', 8, 2],
      ['plank', 20, 2],
    ])
  })

  it('returns the workout in progress instead of starting a second', async () => {
    const database = await onboard(P1)
    const first = await startSession(day(1), database)
    expect(await startSession(day(1), database)).toBe(first)
    expect(await database.workoutSessions.count()).toBe(1)
  })

  it('keeps the plan when a level changes during the session (AC40)', async () => {
    const database = await onboard(P1)
    await startSession(day(1), database)
    await database.userChainLevels.put({ chain: 'squat', level: 3, updatedAt: day(1).toISOString() })
    expect((await activePlan(database)).plan[0]).toMatchObject({ exerciseSlug: 'bodyweight_squat', target: 9 })
  })
})

describe('logSet and rateExercise (spec AC13, AC21, AC22)', () => {
  it('saves a set that a fresh database instance reads back', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 8 }, day(1), database)
    const reopened = freshDb(database.name)
    const active = await getActiveSession(reopened)
    expect(active?.sets).toEqual([
      expect.objectContaining({
        slotPosition: 1,
        exerciseSlug: 'bodyweight_squat',
        setNumber: 1,
        target: 9,
        result: 8,
        rating: null,
      }),
    ])
  })

  it('writes a set once on a double tap and refuses a set out of order', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    const input = { sessionId: id, position: 1, setNumber: 1, result: 9 }
    await Promise.all([logSet(input, day(1), database), logSet(input, day(1), database)])
    expect(await database.sets.count()).toBe(1)
    await expect(
      logSet({ sessionId: id, position: 2, setNumber: 1, result: 6 }, day(1), database),
    ).rejects.toThrow()
  })

  it('rates every set of the exercise', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 2, result: 9 }, day(1), database)
    await rateExercise({ sessionId: id, position: 1, rating: 'easy' }, database)
    expect((await database.sets.toArray()).map((s) => s.rating)).toEqual(['easy', 'easy'])
  })
})

describe('endSession (spec AC23, AC25, AC27)', () => {
  it('deletes a session with no sets and keeps the day', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    expect(await endSession(id, day(1), database)).toBe('deleted')
    expect(await database.workoutSessions.count()).toBe(0)
    expect((await database.userPrograms.toArray())[0]?.nextDayCode).toBe('A')
  })

  it('ends a session, flips the day and stores level changes; a second end changes nothing', async () => {
    const database = await onboard(P1)
    await play(database, day(1), { 2: { results: [10, 10] } })
    const ended = await getLatestEndedSession(database)
    expect(ended?.session).toMatchObject({ status: 'ended', endedAt: day(1).toISOString() })
    expect(ended?.session.levelChanges).toEqual([
      { kind: 'up', position: 2, chain: 'push', fromSlug: 'knee_push_up', toSlug: 'push_up' },
    ])
    expect((await database.userPrograms.toArray())[0]?.nextDayCode).toBe('B')
    expect(await database.userChainLevels.get('push')).toMatchObject({ level: 4 })

    const id = ended?.session.id ?? ''
    expect(await endSession(id, day(2), database)).toBe('ended')
    expect((await database.userPrograms.toArray())[0]?.nextDayCode).toBe('B')
  })

  it('keeps a session with no sets as ended when "Too hard / pain" changed a level, and keeps the day', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, day(1), database)
    expect(await endSession(id, day(1, 10), database)).toBe('ended')
    const ended = await getLatestEndedSession(database)
    expect(ended?.session).toMatchObject({ id, status: 'ended', endedAt: day(1, 10).toISOString() })
    expect(ended?.sets).toEqual([])
    expect(ended?.session.levelChanges).toMatchObject([
      { kind: 'too-hard', position: 2, fromSlug: 'knee_push_up', toSlug: 'incline_push_up' },
    ])
    expect(await database.userChainLevels.get('push')).toMatchObject({ level: 2 })
    expect((await database.userPrograms.toArray())[0]?.nextDayCode).toBe('A')
  })

  it('counts a break from the last session with sets, not a kept empty one (AC37)', async () => {
    const database = await onboard(P1)
    await play(database, day(1))
    const id = await startSession(day(9), database)
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, day(9), database)
    await endSession(id, day(9), database)
    expect(await getHomeStatus(day(9, 12), database)).toMatchObject({ welcomeBack: true })
    await startSession(day(9, 12), database)
    // The squat target matches a run with no empty session in between: both are on a break.
    const squat = (await activePlan(database)).plan[0]
    const fresh = await onboard(P1)
    await play(fresh, day(1))
    await startSession(day(9, 12), fresh)
    expect(squat?.target).toBe((await activePlan(fresh)).plan[0]?.target)
  })

  it('returns null with no ended session', async () => {
    expect(await getLatestEndedSession(await onboard(P1))).toBeNull()
  })
})

describe('progression through history (spec AC31-AC39)', () => {
  it('raises the target from the last Workout A: Knee Push-up 6, 6 Good → 7 (AC31)', async () => {
    const database = await onboard(P1)
    await play(database, day(1))
    await play(database, day(3))
    await startSession(day(5), database)
    expect((await activePlan(database)).plan[1]).toMatchObject({ exerciseSlug: 'knee_push_up', target: 7 })
  })

  it('shares a level up with Workout B, which restarts at target_min (AC32, AC39)', async () => {
    const database = await onboard(P1)
    await play(database, day(1), { 1: { results: [9, 9], rating: 'easy' }, 2: { results: [10, 10] } })
    await startSession(day(3), database)
    const planB = (await activePlan(database)).plan
    expect(planB[1]).toMatchObject({ exerciseSlug: 'push_up', target: 6 })
    // Workout B's squat slot has its own history: none yet, so the placement target.
    expect(planB[0]).toMatchObject({ exerciseSlug: 'bodyweight_squat', target: 9 })
  })

  it('drops a level at target_min and missed by 3 (AC33)', async () => {
    const database = await onboard(P1)
    await play(database, day(1), { 2: { results: [6, 3] } })
    await play(database, day(3))
    await startSession(day(5), database)
    expect((await activePlan(database)).plan[1]).toMatchObject({ exerciseSlug: 'incline_push_up', target: 6 })
  })

  it('after "Too hard / pain", progresses from the post-switch sets only (AC34)', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 2, result: 9 }, day(1), database)
    await rateExercise({ sessionId: id, position: 1, rating: 'good' }, database)
    await logSet({ sessionId: id, position: 2, setNumber: 1, result: 2 }, day(1), database)
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, day(1, 10), database)
    expect((await activePlan(database)).plan[1]).toMatchObject({
      exerciseSlug: 'incline_push_up',
      target: 6,
    })
    await logSet({ sessionId: id, position: 2, setNumber: 2, result: 10 }, day(1, 10), database)
    await rateExercise({ sessionId: id, position: 2, rating: 'good' }, database)
    await endSession(id, day(1, 11), database)
    // No other progression that session: still level 2.
    expect(await database.userChainLevels.get('push')).toMatchObject({ level: 2 })

    await play(database, day(3))
    await startSession(day(5), database)
    // All post-switch sets at target_max → target_max at the same level.
    expect((await activePlan(database)).plan[1]).toMatchObject({ exerciseSlug: 'incline_push_up', target: 10 })
  })

  it('ignores a slot skipped at level 1 and falls back to its previous session (AC34)', async () => {
    const database = await onboard(P1)
    await play(database, day(1)) // Superman 8, 8 Good → 9
    await play(database, day(3))
    const id = await startSession(day(5), database)
    expect((await activePlan(database)).plan[3]).toMatchObject({ exerciseSlug: 'superman', target: 9 })
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, day(5), database)
    await logSet({ sessionId: id, position: 1, setNumber: 2, result: 9 }, day(5), database)
    await rateExercise({ sessionId: id, position: 1, rating: 'good' }, database)
    await skipExercise({ sessionId: id, position: 2 }, database)
    await skipExercise({ sessionId: id, position: 3 }, database)
    await skipExercise({ sessionId: id, position: 4 }, database)
    await endSession(id, day(5), database)
    await play(database, day(7))
    await startSession(day(9), database)
    expect((await activePlan(database)).plan[3]).toMatchObject({ exerciseSlug: 'superman', target: 9 })
  })

  it('adds a set at the top level and keeps it (AC32)', async () => {
    const database = await onboard(ADVANCED)
    await play(database, day(1), { 4: { results: [12, 12, 12] } })
    await play(database, day(3))
    await startSession(day(5), database)
    expect((await activePlan(database)).plan[3]).toMatchObject({
      exerciseSlug: 'elevated_single_leg_hip_thrust',
      target: 8,
      sets: 4,
    })
    const ended = await play(database, day(5))
    expect(ended[3]?.sets).toBe(4)
    await play(database, day(7))
    await startSession(day(9), database)
    expect((await activePlan(database)).plan[3]).toMatchObject({ target: 9, sets: 4 })
  })

  it('lightens targets after 7+ days off (AC37)', async () => {
    const database = await onboard(P1)
    await play(database, day(1), { 1: { results: [9, 9], rating: 'easy' } }) // squat → 11
    await play(database, day(3))
    expect(await getHomeStatus(day(10), database)).toMatchObject({ welcomeBack: true })
    await startSession(day(10), database)
    // 11 → floor(9.35) = 9; Knee Push-up 7 → 5 → 6.
    const plan = (await activePlan(database)).plan
    expect(plan[0]).toMatchObject({ exerciseSlug: 'bodyweight_squat', target: 9 })
    expect(plan[1]).toMatchObject({ exerciseSlug: 'knee_push_up', target: 6 })
  })

  it('removes a set in a deload week only (AC38)', async () => {
    const database = await onboard(P1)
    expect(await getHomeStatus(day(29), database)).toMatchObject({ deload: true })
    await play(database, day(29))
    const latest = await getLatestEndedSession(database)
    expect(latest?.session.plan.map((e) => e.sets)).toEqual([1, 1, 1, 1, 1])
    await play(database, new Date(2027, 0, 5, 9))
    await startSession(new Date(2027, 0, 6, 9), database)
    expect((await activePlan(database)).plan.map((e) => e.sets)).toEqual([2, 2, 2, 2, 2])
  })
})

describe('rateAndEnd and skipAndEnd (spec AC14, AC18; one transaction)', () => {
  it('rates the last exercise and ends the workout', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, day(1), database)
    expect(await rateAndEnd({ sessionId: id, position: 1, rating: 'easy' }, day(1), database)).toBe('ended')
    expect((await database.sets.toArray()).map((s) => s.rating)).toEqual(['easy'])
    expect((await getLatestEndedSession(database))?.session.id).toBe(id)
  })

  it('saves neither the rating nor the end when ending fails', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, day(1), database)
    vi.spyOn(database.userPrograms, 'update').mockRejectedValueOnce(new Error('disk full'))
    await expect(rateAndEnd({ sessionId: id, position: 1, rating: 'easy' }, day(1), database)).rejects.toThrow()
    expect((await database.sets.toArray()).map((s) => s.rating)).toEqual([null])
    expect((await activePlan(database)).status).toBe('active')
  })

  it('skips the last exercise and ends; with nothing logged, deletes the session', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    expect(await skipAndEnd({ sessionId: id, position: 1 }, day(1), database)).toBe('deleted')
    expect(await database.workoutSessions.count()).toBe(0)
  })

  it('saves neither the skip nor the end when ending fails', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, day(1), database)
    vi.spyOn(database.userPrograms, 'update').mockRejectedValueOnce(new Error('disk full'))
    await expect(skipAndEnd({ sessionId: id, position: 5 }, day(1), database)).rejects.toThrow()
    expect((await activePlan(database)).skipped).toEqual([])
  })
})

describe('switchToEasier and skipExercise (spec AC18)', () => {
  it('switches once on a double tap', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    const input = { sessionId: id, position: 2, fromSlug: 'knee_push_up' }
    await switchToEasier(input, day(1), database)
    await switchToEasier(input, day(1), database)
    expect(await database.userChainLevels.get('push')).toMatchObject({ level: 2 })
    expect((await activePlan(database)).levelChanges).toHaveLength(1)
  })

  it('changes nothing when the write fails part way', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    vi.spyOn(database.workoutSessions, 'update').mockRejectedValueOnce(new Error('disk full'))
    await expect(
      switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, day(1), database),
    ).rejects.toThrow()
    expect(await database.userChainLevels.get('push')).toMatchObject({ level: 3 })
    expect((await activePlan(database)).plan[1]?.exerciseSlug).toBe('knee_push_up')
  })

  it('refuses to switch at level 1', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await expect(
      switchToEasier({ sessionId: id, position: 4, fromSlug: 'superman' }, day(1), database),
    ).rejects.toThrow()
  })

  it('records a skipped slot once', async () => {
    const database = await onboard(P1)
    const id = await startSession(day(1), database)
    await skipExercise({ sessionId: id, position: 4 }, database)
    await skipExercise({ sessionId: id, position: 4 }, database)
    expect((await activePlan(database)).skipped).toEqual([4])
  })
})

describe('getHomeStatus (spec AC3, AC5)', () => {
  it('reports a workout in progress', async () => {
    const database = await onboard(P1)
    expect(await getHomeStatus(day(1), database)).toEqual({
      inProgress: false,
      deload: false,
      welcomeBack: false,
    })
    await startSession(day(1), database)
    expect(await getHomeStatus(day(1), database)).toMatchObject({ inProgress: true })
  })
})

describe('targets after a placement retest (retest spec AC11)', () => {
  it('starts raised chains fresh from the new result and leaves the others as they were', async () => {
    const database = await onboard(P1)
    await play(database, day(1)) // Workout A, as prescribed
    await saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now: day(3, 8) }, database)

    // Workout B: squat untouched (65% of the first test's 15), push 4 from 65% of 14.
    const b = await play(database, day(3))
    expect(targets(b).slice(0, 2)).toEqual([
      ['bodyweight_squat', 9, 2],
      ['push_up', 9, 2],
    ])

    // The next Workout A: squat from its history (9, 9 Good → 10), push still fresh.
    await startSession(day(5), database)
    expect(targets((await activePlan(database)).plan).slice(0, 2)).toEqual([
      ['bodyweight_squat', 10, 2],
      ['push_up', 9, 2],
    ])
  })

  it('starts every slot fresh after a program change', async () => {
    const database = await onboard(P1)
    await play(database, day(1))
    await saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now: day(3, 8) }, database)
    await startSession(day(3), database)
    expect(targets((await activePlan(database)).plan)).toEqual([
      ['push_up', 8, 3],
      ['split_squat', 12, 3],
      ['prone_ytw', 10, 3],
      ['single_leg_glute_bridge', 8, 3],
      ['plank_shoulder_tap', 39, 3],
      ['mountain_climbers', 30, 2],
    ])
  })

  it('uses target_min for a chain kept above its new placement level', async () => {
    const database = await onboard(P1)
    // Push already at 5 (earned), retest places it at 4: kept at 5, set by the program change.
    await database.userChainLevels.put({ chain: 'push', level: 5, updatedAt: day(2).toISOString() })
    await saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now: day(3, 8) }, database)
    await startSession(day(3), database)
    expect(targets((await activePlan(database)).plan)[0]).toEqual(['decline_push_up', 8, 3])
  })
})

describe('workouts with an exercise types selection (exercise types spec AC9, AC13, AC21)', () => {
  // Advanced with Hips + Finishers: A is hinge (4) + burpee (6); B gets hinge
  // added at position 103 before the climbers finisher (8).
  async function onboardHips() {
    const database = freshDb()
    const results = { pushUpsMax: 30, squats60s: 50, plankSec: 100 }
    await saveOnboarding(
      { results, assignment: assignProgram(results, catalog, ['hinge', 'finishers']), now: assigned, types: ['hinge', 'finishers'] },
      database,
    )
    return database
  }

  it('starts each workout with only the selected types, an added slot before the finisher', async () => {
    const database = await onboardHips()
    const planA = await play(database, day(2))
    expect(planA.map((e) => [e.position, e.chain])).toEqual([
      [4, 'hinge'],
      [6, 'burpee'],
    ])
    await startSession(day(4), database)
    expect((await activePlan(database)).plan.map((e) => [e.position, e.chain])).toEqual([
      [103, 'hinge'],
      [8, 'climbers'],
    ])
  })

  it('progresses the added slot at the end of the workout', async () => {
    const database = await onboardHips()
    await play(database, day(2))
    // Hinge is at its top level (3), so every set at target max 12 adds a set.
    const planB = await play(database, day(4), { 103: { results: [12, 12, 12] } })
    expect(planB[0]?.position).toBe(103)
    const ended = await getLatestEndedSession(database)
    expect(ended?.session.levelChanges).toContainEqual(
      expect.objectContaining({ kind: 'extra-set', position: 103, chain: 'hinge', sets: 4 }),
    )
  })

  it('switches an added slot to the easier variant with that slot\'s targets', async () => {
    const database = await onboardHips()
    await play(database, day(2))
    const id = await startSession(day(4), database)
    const entry = (await activePlan(database)).plan[0]
    if (!entry) throw new Error('no entry')
    await switchToEasier({ sessionId: id, position: 103, fromSlug: entry.exerciseSlug }, day(4), database)
    const switched = (await activePlan(database)).plan[0]
    expect(switched).toMatchObject({ position: 103, target: 8, baseSets: 3 })
    expect(switched?.exerciseSlug).not.toBe(entry.exerciseSlug)
  })

  it('AC14: an added slot removed and added again continues from its own history', async () => {
    // Intermediate with only Push: B gets Push added at position 100.
    const database = freshDb()
    const results = { pushUpsMax: 14, squats60s: null, plankSec: null }
    await saveOnboarding(
      { results, assignment: assignProgram(results, catalog, ['push']), now: assigned, types: ['push'] },
      database,
    )
    const none = { pushUpsMax: null, squats60s: null, plankSec: null }
    await play(database, day(2))
    const firstB = await play(database, day(4), { 100: { results: [11, 11, 11] } }) // below max 12: no level up
    const first = firstB.find((e) => e.position === 100)
    if (!first) throw new Error('no added slot')

    // With Calves selected, B is not empty, so Push leaves B (AC10)...
    await saveExerciseTypes({ equipment: [], types: ['push', 'calves'], tests: [], results: none, now: day(5) }, database)
    await play(database, day(6))
    expect((await play(database, day(8))).map((e) => e.position)).not.toContain(100)
    // ...and comes back at the same position when Calves is unchecked.
    await saveExerciseTypes({ equipment: [], types: ['push'], tests: [], results: none, now: day(9) }, database)
    await play(database, day(10))
    await startSession(day(12), database)
    const again = (await activePlan(database)).plan.find((e) => e.position === 100)
    expect(again?.exerciseSlug).toBe(first.exerciseSlug)
    expect(again?.target).toBeGreaterThan(first.target)
  })

  it('a workout started before a selection change keeps its plan (AC21)', async () => {
    const database = await onboard(P1)
    await startSession(day(2), database)
    const before = (await activePlan(database)).plan
    await database.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    expect((await activePlan(database)).plan).toEqual(before)
  })
})


describe('workouts with a pull-up bar (pull-up bar spec AC9-AC14)', () => {
  // Advanced: Pull is A position 3 (4 sets, 6-12) and B position 4 (3 sets, 8-12), level 5.
  const NO_RESULTS: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }
  const ALL = ['push', 'shoulder', 'squat', 'hinge', 'calves', 'pull', 'plank', 'core_front', 'side_plank', 'finishers'] as const
  const toggle = (database: PlainFitDb, bar: boolean, at: Date) =>
    saveExerciseTypes(
      { types: [...ALL], equipment: bar ? ['pull_up_bar'] : [], tests: [], results: NO_RESULTS, now: at },
      database,
    )
  const pullOf = <T extends { chain: string }>(plan: T[]) => plan.find((e) => e.chain === 'pull')
  async function advancedAt(level: number) {
    const database = await onboard(ADVANCED)
    await database.userChainLevels.put({ chain: 'pull', level, updatedAt: assigned.toISOString() })
    return database
  }
  /** Starts the next workout and logs every slot at its target (or the override), rating all but the last; not ended. */
  async function logAll(database: PlainFitDb, now: Date, overrides: Overrides = {}) {
    const id = await startSession(now, database)
    const { plan } = await activePlan(database)
    for (const [index, entry] of plan.entries()) {
      const results = overrides[entry.position]?.results ?? Array<number>(entry.sets).fill(entry.target)
      for (const [i, result] of results.entries()) {
        await logSet({ sessionId: id, position: entry.position, setNumber: i + 1, result }, now, database)
      }
      if (index < plan.length - 1) await rateExercise({ sessionId: id, position: entry.position, rating: 'good' }, database)
    }
    return id
  }
  const pullLevel = async (database: PlainFitDb) => (await database.userChainLevels.get('pull'))?.level

  it('AC12: stored 7 without the bar plans Table Inverted Row at target_min, with top 5', async () => {
    const database = await advancedAt(7)
    await startSession(day(2), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({
      exerciseSlug: 'table_inverted_row',
      target: 6,
      topLevel: 5,
    })
  })

  it('AC12, AC13: unchecking and checking again with no workout in between restarts Negative Pull-up at target_min', async () => {
    const database = await advancedAt(7)
    await toggle(database, true, day(1, 10))
    await play(database, day(2), { 3: { results: [10, 10, 10, 10] } }) // A: Negative 6 → 7 next time
    await play(database, day(3)) // B
    await toggle(database, false, day(4, 8))
    await toggle(database, true, day(4, 9))
    await startSession(day(5), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'negative_pull_up', target: 6 })
  })

  it('AC10: maxed at Table Inverted Row without the bar, then checking it keeps the extra set', async () => {
    const database = await advancedAt(5)
    await play(database, day(2), { 3: { results: [12, 12, 12, 12] } }) // A: top 5, +1 set
    await play(database, day(3)) // B
    await toggle(database, true, day(4, 8))
    await startSession(day(5), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({
      exerciseSlug: 'table_inverted_row',
      target: 6,
      sets: 5,
      topLevel: 8,
    })
  })

  it('without the toggles, Negative Pull-up continues from its history (control)', async () => {
    const database = await advancedAt(7)
    await toggle(database, true, day(1, 10))
    await play(database, day(2), { 3: { results: [10, 10, 10, 10] } })
    await play(database, day(3))
    await startSession(day(5), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'negative_pull_up', target: 7 })
  })

  it('AC13: across days: A on Negative, uncheck, B on Table Inverted Row, check again → A at target_min', async () => {
    const database = await advancedAt(7)
    await toggle(database, true, day(1, 10))
    await play(database, day(2), { 3: { results: [10, 10, 10, 10] } })
    await toggle(database, false, day(3, 8))
    const planB = await play(database, day(3, 9))
    expect(pullOf(planB)?.exerciseSlug).toBe('table_inverted_row')
    await toggle(database, true, day(4, 8))
    await startSession(day(5), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'negative_pull_up', target: 6 })
  })

  it('AC13: unchecking and checking again during a workout leaves that whole workout out of the history', async () => {
    const database = await advancedAt(7)
    await toggle(database, true, day(1, 10))
    await play(database, day(2), { 3: { results: [10, 10, 10, 10] } }) // A: Negative 6 → 7 next time
    await play(database, day(3)) // B
    // Day A again: first two Negative sets 9, then the toggles, then two sets of 6.
    const id = await startSession(day(5), database)
    const { plan } = await activePlan(database)
    for (const [index, entry] of plan.entries()) {
      const results = entry.position === 3 ? [9, 9, 6, 6] : Array<number>(entry.sets).fill(entry.target)
      for (const [i, result] of results.entries()) {
        if (entry.position === 3 && i === 2) {
          await toggle(database, false, day(5, 10))
          await toggle(database, true, day(5, 11))
        }
        // Sets before the toggles are logged before them, the rest after.
        const at = entry.position === 3 && i >= 2 ? day(5, 12) : day(5, 9)
        await logSet({ sessionId: id, position: entry.position, setNumber: i + 1, result }, at, database)
      }
      if (index < plan.length - 1) await rateExercise({ sessionId: id, position: entry.position, rating: 'good' }, database)
    }
    await endSession(id, day(5, 13), database)
    await play(database, day(6)) // B
    await startSession(day(7), database)
    // Not judged on the two sets after the toggles alone: a restart at target_min.
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'negative_pull_up', target: 6 })
  })

  it('a toggle writes no level row, so it cannot undo another device\'s level change', async () => {
    const database = await advancedAt(7)
    await database.syncOutbox.clear()
    await toggle(database, true, day(2))
    await toggle(database, false, day(3))
    expect(await database.userChainLevels.get('pull')).toEqual({
      chain: 'pull',
      level: 7,
      updatedAt: assigned.toISOString(),
    })
    expect((await database.syncOutbox.toArray()).map((e) => e.table)).not.toContain('userChainLevels')
  })

  it('toggling at Pull level 3 doesn\'t restart the Pull target', async () => {
    const database = await advancedAt(3)
    await play(database, day(2), { 3: { results: [8, 8, 8, 8] } }) // 6 → 7
    await play(database, day(3))
    await toggle(database, true, day(4, 8))
    await toggle(database, false, day(4, 9))
    await startSession(day(5), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'prone_ytw', target: 7 })
  })

  it('AC9: with the bar, a maxed Table Inverted Row levels up to Scapular Pull-up at target_min', async () => {
    const database = await advancedAt(5)
    await toggle(database, true, day(1, 10))
    await play(database, day(2), { 3: { results: [12, 12, 12, 12] } })
    expect(await pullLevel(database)).toBe(6)
    await startSession(day(3), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'scapular_pull_up', target: 8 })
  })

  it('AC10: without the bar, a maxed Table Inverted Row adds a set and the level stays 5', async () => {
    const database = await advancedAt(5)
    await play(database, day(2), { 3: { results: [12, 12, 12, 12] } })
    await play(database, day(3))
    expect(await pullLevel(database)).toBe(5)
    await startSession(day(4), database)
    expect(pullOf((await activePlan(database)).plan)).toMatchObject({
      exerciseSlug: 'table_inverted_row',
      target: 6,
      sets: 5,
    })
  })

  it('AC12: "Too hard / pain" on the shown level 5 at stored 7 drops to Towel Door Row (4)', async () => {
    const database = await advancedAt(7)
    const id = await startSession(day(2), database)
    await switchToEasier({ sessionId: id, position: 3, fromSlug: 'table_inverted_row' }, day(2), database)
    expect(await pullLevel(database)).toBe(4)
    expect(pullOf((await activePlan(database)).plan)?.exerciseSlug).toBe('towel_door_row')
  })

  it('AC14: checking the bar mid-workout keeps the plan; level 5 maxed then adds a set and stored 7 stays', async () => {
    const database = await advancedAt(7)
    const id = await logAll(database, day(2), { 3: { results: [12, 12, 12, 12] } })
    const before = (await activePlan(database)).plan
    await toggle(database, true, day(2, 10))
    expect((await activePlan(database)).plan).toEqual(before)
    await endSession(id, day(2, 11), database)
    expect(await pullLevel(database)).toBe(7)
    expect((await getLatestEndedSession(database))?.session.levelChanges).toContainEqual(
      expect.objectContaining({ kind: 'extra-set', chain: 'pull', exerciseSlug: 'table_inverted_row', sets: 5 }),
    )
  })

  it('AC14: unchecking the bar mid-workout still levels up as the workout started (level 6)', async () => {
    const database = await advancedAt(5)
    await toggle(database, true, day(1, 10))
    const id = await logAll(database, day(2), { 3: { results: [12, 12, 12, 12] } })
    await toggle(database, false, day(2, 10))
    await endSession(id, day(2, 11), database)
    expect(await pullLevel(database)).toBe(6)
  })

  it('AC14: the same through "Finish workout" (rateAndEnd, one transaction)', async () => {
    const database = await advancedAt(5)
    await toggle(database, true, day(1, 10))
    const id = await logAll(database, day(2), { 3: { results: [12, 12, 12, 12] } })
    await toggle(database, false, day(2, 10))
    const { plan } = await activePlan(database)
    const lastPosition = plan.at(-1)?.position
    if (lastPosition === undefined) throw new Error('empty plan')
    await rateAndEnd({ sessionId: id, position: lastPosition, rating: 'good' }, day(2, 11), database)
    expect(await pullLevel(database)).toBe(6)
  })
})

// Choose individual exercises spec AC12, AC14, AC16-AC19.
describe('picked slots in workouts', () => {
  const INTERMEDIATE: PlacementResults = { pushUpsMax: 14, squats60s: 30, plankSec: 45 }
  const INTERMEDIATE_NONE: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }

  async function onboardPicked(picks: string[], exerciseResults: Record<string, number>) {
    const database = freshDb()
    await saveOnboarding(
      {
        results: INTERMEDIATE,
        assignment: assignProgram(INTERMEDIATE, catalog, undefined, picks),
        now: assigned,
        picks,
        exerciseResults,
      },
      database,
    )
    return database
  }

  const pushEntry = (plan: { position: number; exerciseSlug: string; target: number; sets: number }[]) =>
    plan.find((e) => e.position === 1003)

  it('plans the picked exercise from 65% of its test, then raises it with no cap', async () => {
    const database = await onboardPicked(['knee_push_up'], { knee_push_up: 20 })
    const first = await play(database, day(1))
    expect(pushEntry(first)).toMatchObject({ exerciseSlug: 'knee_push_up', target: 13, sets: 3 })
    expect(first.some((e) => e.chain === 'push' && e.position !== 1003)).toBe(false)
    await play(database, day(3))
    await startSession(day(5), database)
    expect(pushEntry((await activePlan(database)).plan)).toMatchObject({ target: 14, sets: 3 })
    // A picked slot never changes the stored level.
    expect(await database.userChainLevels.get('push')).toMatchObject({ level: 4 })
  })

  it('a picked Push-up starts from the push-ups placement test', async () => {
    const database = await onboardPicked(['push_up'], {})
    await startSession(day(1), database)
    expect(pushEntry((await activePlan(database)).plan)).toBeUndefined()
    expect((await activePlan(database)).plan[0]).toMatchObject({ exerciseSlug: 'push_up', position: 1004, target: 9 })
  })

  it('AC19: a skip restarts at target_min; a skip at target_min also takes a set, once', async () => {
    const database = await onboardPicked(['knee_push_up'], { knee_push_up: 20 })
    const skipOnce = async (date: number) => {
      const id = await startSession(day(date), database)
      const session = await activePlan(database)
      await logSet({ sessionId: id, position: 1003, setNumber: 1, result: 5 }, day(date), database)
      await skipExercise({ sessionId: id, position: 1003 }, database)
      await expect(
        switchToEasier({ sessionId: id, position: 1003, fromSlug: 'knee_push_up' }, day(date), database),
      ).rejects.toThrow()
      await endSession(id, day(date), database)
      return pushEntry(session.plan)
    }
    expect(await skipOnce(1)).toMatchObject({ target: 13, sets: 3 })
    await play(database, day(2))
    expect(await skipOnce(3)).toMatchObject({ target: 8, sets: 3 })
    await play(database, day(4))
    expect(await skipOnce(5)).toMatchObject({ target: 8, sets: 2 })
    await play(database, day(6))
    // Skipped at target_min: the next session has one set fewer, the one after it the normal count.
    expect(pushEntry(await play(database, day(7)))).toMatchObject({ target: 8, sets: 2 })
    await play(database, day(8))
    expect(pushEntry(await play(database, day(9)))).toMatchObject({ target: 9, sets: 3 })
  })

  it('AC16: back to Automatic and picked again continues the picked history', async () => {
    const database = await onboardPicked(['knee_push_up'], { knee_push_up: 20 })
    await play(database, day(1))
    await play(database, day(2))
    const save = (picks: string[]) =>
      saveExerciseTypes({ types: [...ALL_TYPES], equipment: [], tests: [], results: INTERMEDIATE_NONE, now: day(2, 12), picks }, database)
    await save([])
    expect(pushEntry(await play(database, day(3)))).toBeUndefined()
    await play(database, day(4))
    await save(['knee_push_up'])
    await startSession(day(5), database)
    expect(pushEntry((await activePlan(database)).plan)).toMatchObject({ exerciseSlug: 'knee_push_up', target: 14 })
  })

  it('AC19: a workout with only a picked skip and no sets is kept, and the next starts lighter', async () => {
    const database = await onboardPicked(['knee_push_up'], { knee_push_up: 20 })
    const id = await startSession(day(1), database)
    await skipExercise({ sessionId: id, position: 1003 }, database)
    expect(await endSession(id, day(1), database)).toBe('ended')
    await startSession(day(2), database)
    expect(pushEntry((await activePlan(database)).plan)).toMatchObject({ target: 8, sets: 3 })
  })
})
