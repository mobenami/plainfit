import { afterEach, describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { PlainFitDb } from './db'
import { getEndedSession, getHistory } from './historyRepository'
import { saveOnboarding } from './onboardingRepository'
import { endSession, logSet, startSession, switchToEasier } from './workoutRepository'
import { assignProgram, type PlacementResults } from '../domain/placement'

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
const day = (date: number, hour = 9) => new Date(2026, 11, date, hour)

async function onboard(results: PlacementResults = P1, at = day(1, 8)) {
  const database = freshDb()
  await saveOnboarding({ results, assignment: assignProgram(results, catalog), now: at }, database)
  return database
}

/** Starts a workout, logs `squats` on slot 1 and ends it. Returns its id. */
async function workout(database: PlainFitDb, now: Date, squats: number[]) {
  const id = await startSession(now, database)
  for (const [i, result] of squats.entries()) {
    await logSet({ sessionId: id, position: 1, setNumber: i + 1, result }, now, database)
  }
  await endSession(id, now, database)
  return id
}

describe('getHistory (history spec AC12, AC13, AC18)', () => {
  it('lists ended workouts newest first with their sets, without the one in progress', async () => {
    const database = await onboard()
    const first = await workout(database, day(1), [9, 9])
    const second = await workout(database, day(3), [10])
    const active = await startSession(day(5), database)

    const { ended } = await getHistory(database)
    expect(ended.map((e) => e.session.id)).toEqual([second, first])
    expect(ended.map((e) => e.sets.map((s) => s.result))).toEqual([[10], [9, 9]])
    expect(ended.some((e) => e.session.id === active)).toBe(false)
  })

  it('includes an ended workout with no sets (kept for a too-hard switch)', async () => {
    const database = await onboard()
    const id = await startSession(day(1), database)
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, day(1), database)
    await endSession(id, day(1), database)

    const { ended } = await getHistory(database)
    expect(ended).toHaveLength(1)
    expect(ended[0]?.sets).toEqual([])
  })

  it('returns the first placement test, not the latest', async () => {
    const database = await onboard()
    await database.placementResults.add({
      id: crypto.randomUUID(),
      pushUpsMax: 14,
      squats60s: 18,
      plankSec: 30,
      takenAt: day(10).toISOString(),
    })
    expect((await getHistory(database)).firstPlacement).toMatchObject(P1)
  })

  it("after a sync merge, uses the current program's onboarding test, not an earlier one for another program (auth spec open question 2)", async () => {
    const database = await onboard()
    // Another device's onboarding test, a day earlier, for the intermediate program.
    await database.placementResults.add({
      id: crypto.randomUUID(), pushUpsMax: 10, squats60s: 35, plankSec: 60, takenAt: new Date(2026, 10, 30, 8).toISOString(),
    })
    expect((await getHistory(database)).firstPlacement).toMatchObject(P1)
  })

  it('is empty on a device with no workouts', async () => {
    expect(await getHistory(await onboard())).toMatchObject({ ended: [] })
    expect(await getHistory(freshDb())).toEqual({ ended: [], firstPlacement: null })
  })
})

describe('getEndedSession (history spec AC14)', () => {
  it('returns an ended workout with its sets', async () => {
    const database = await onboard()
    const id = await workout(database, day(1), [9, 8])
    const found = await getEndedSession(id, database)
    expect(found?.session.id).toBe(id)
    expect(found?.sets.map((s) => s.result).toSorted()).toEqual([8, 9])
  })

  it('returns null for an unknown id and for the workout in progress', async () => {
    const database = await onboard()
    const active = await startSession(day(1), database)
    expect(await getEndedSession(crypto.randomUUID(), database)).toBeNull()
    expect(await getEndedSession(active, database)).toBeNull()
  })
})
