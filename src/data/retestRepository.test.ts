import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from './catalog'
import { PlainFitDb } from './db'
import { saveOnboarding } from './onboardingRepository'
import {
  dismissRetestPrompt,
  getLatestRetest,
  getRetestDue,
  RetestBlockedError,
  saveRetest,
} from './retestRepository'
import { StaleSelectionError } from './exerciseTypesRepository'
import { startSession } from './workoutRepository'
import type { ExerciseType } from '../domain/exerciseTypes'
import { assignProgram, type PlacementResults } from '../domain/placement'

const opened: PlainFitDb[] = []

function freshDb(name = `test-${crypto.randomUUID()}`) {
  const database = new PlainFitDb(name)
  opened.push(database)
  return database
}

afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(opened.splice(0).map((d) => d.delete()))
})

const P1: PlacementResults = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const assigned = new Date(2026, 11, 1, 8)
const day = (month: number, date: number, year = 2026) => new Date(year, month - 1, date, 12)

async function onboard(results: PlacementResults = P1) {
  const database = freshDb()
  await saveOnboarding({ results, assignment: assignProgram(results, catalog), now: assigned }, database)
  return database
}

const levelMap = async (database: PlainFitDb) =>
  Object.fromEntries((await database.userChainLevels.toArray()).map((l) => [l.chain, l]))

describe('saveRetest after a sync merge', () => {
  // Exercise types spec AC25 changed this: "was" is each test's latest earlier
  // result, whichever device took it (it used to be the current program's newest test).
  it("compares with each test's latest result, another device's included", async () => {
    const database = await onboard()
    await database.placementResults.add({
      id: crypto.randomUUID(), pushUpsMax: 10, squats60s: 35, plankSec: 60, takenAt: day(12, 2).toISOString(),
    })
    await saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now: day(12, 3) }, database)
    expect((await getLatestRetest(database))?.previous).toEqual({ pushUpsMax: 10, squats60s: 35, plankSec: 60 })
  })
})

describe('saveRetest (retest spec AC5-AC12, AC16)', () => {
  it('same program: adds the retest, raises push only, leaves the program alone', async () => {
    const database = await onboard()
    const before = await levelMap(database)
    const now = day(12, 3)
    await saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now }, database)

    const latest = await database.placementResults.orderBy('takenAt').last()
    expect(latest).toMatchObject({
      pushUpsMax: 14,
      squats60s: 18,
      plankSec: 30,
      takenAt: now.toISOString(),
      retest: {
        previous: P1,
        fromProgramSlug: 'beginner_3x',
        toProgramSlug: 'beginner_3x',
        raised: [{ chain: 'push', fromLevel: 3, toLevel: 4 }],
      },
    })
    const after = await levelMap(database)
    expect(after.push).toEqual({ chain: 'push', level: 4, updatedAt: now.toISOString() })
    expect(after.squat).toEqual(before.squat)
    expect(after.plank).toEqual(before.plank)
    expect(await database.userPrograms.toArray()).toEqual([
      expect.objectContaining({ programSlug: 'beginner_3x', startedAt: assigned.toISOString(), nextDayCode: 'A' }),
    ])
  })

  it('program change: new program, week 1 and Workout A, every chain written, dismissal cleared', async () => {
    const database = await onboard()
    await dismissRetestPrompt(day(12, 29), database)
    const program = await database.userPrograms.toCollection().first()
    await database.userPrograms.put({ ...program!, nextDayCode: 'B' })
    const now = day(12, 29)
    await saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now }, database)

    const [saved] = await database.userPrograms.toArray()
    expect(saved).toEqual({
      id: program?.id,
      programSlug: 'intermediate_3x',
      startedAt: now.toISOString(),
      nextDayCode: 'A',
    })
    const after = await levelMap(database)
    for (const chain of ['push', 'squat', 'plank', 'hinge', 'pull', 'calves', 'core_front', 'side_plank', 'shoulder', 'climbers', 'burpee']) {
      expect(after[chain]?.updatedAt).toBe(now.toISOString())
    }
    expect(after.shoulder?.level).toBe(1)
    expect(after.pull?.level).toBe(3)
  })

  it('refuses with a workout in progress and writes nothing (AC6)', async () => {
    const database = await onboard()
    await startSession(day(12, 3), database)
    const before = await levelMap(database)
    await expect(
      saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now: day(12, 3) }, database),
    ).rejects.toBeInstanceOf(RetestBlockedError)
    expect(await database.placementResults.count()).toBe(1)
    expect(await levelMap(database)).toEqual(before)
  })

  it('rolls everything back when a write fails (AC5)', async () => {
    const database = await onboard()
    const before = await levelMap(database)
    vi.spyOn(database.userChainLevels, 'bulkPut').mockRejectedValueOnce(new Error('QuotaExceededError'))
    await expect(
      saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now: day(12, 3) }, database),
    ).rejects.toThrow('QuotaExceededError')
    expect(await database.placementResults.count()).toBe(1)
    expect((await database.userPrograms.toArray())[0]?.programSlug).toBe('beginner_3x')
    expect(await levelMap(database)).toEqual(before)
  })
})

describe('getLatestRetest (retest spec AC13, AC15)', () => {
  it('is null before any retest, then returns the most recent one', async () => {
    const database = await onboard()
    expect(await getLatestRetest(database)).toBeNull()
    await saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now: day(12, 3) }, database)
    await saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now: day(12, 10) }, database)
    const latest = await getLatestRetest(database)
    expect(latest).toMatchObject({
      results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 },
      previous: { pushUpsMax: 14, squats60s: 18, plankSec: 30 },
    })
    expect(latest?.fromProgram.slug).toBe('beginner_3x')
    expect(latest?.toProgram.slug).toBe('intermediate_3x')
  })
})

describe('getRetestDue and dismissRetestPrompt (retest spec AC1, AC16)', () => {
  it('is due from week 5 until "Not now", then again at week 10', async () => {
    const database = await onboard()
    expect(await getRetestDue(day(12, 28), database)).toBe(false)
    expect(await getRetestDue(day(12, 29), database)).toBe(true)
    await dismissRetestPrompt(day(12, 29), database)
    expect(await getRetestDue(day(12, 29), database)).toBe(false)
    expect(await getRetestDue(day(1, 26, 2027), database)).toBe(false)
    expect(await getRetestDue(day(2, 2, 2027), database)).toBe(true)
  })

  it('counts a retest taken in the mark, but not one before it', async () => {
    const early = await onboard()
    await saveRetest({ results: P1, now: day(12, 10) }, early)
    expect(await getRetestDue(day(12, 29), early)).toBe(true)

    const inMark = await onboard()
    await saveRetest({ results: P1, now: day(12, 30) }, inMark)
    expect(await getRetestDue(day(2, 1, 2027), inMark)).toBe(false)
    expect(await getRetestDue(day(2, 2, 2027), inMark)).toBe(true)
  })

  it('restarts the weeks after a program change (AC10)', async () => {
    const database = await onboard()
    await saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now: day(12, 29) }, database)
    expect(await getRetestDue(day(12, 29), database)).toBe(false)
    expect(await getRetestDue(day(1, 26, 2027), database)).toBe(true)
  })
})

describe('saveRetest with an exercise types selection (exercise types spec AC23, AC25)', () => {
  it('uses only the tests of the selected types, and "was" is each test\'s latest result', async () => {
    const database = freshDb()
    const first = { pushUpsMax: 3, squats60s: null, plankSec: 25 }
    const types = ['push', 'plank', 'pull'] as const
    await saveOnboarding({ results: first, assignment: assignProgram(first, catalog, [...types]), now: assigned, types: [...types] }, database)
    await saveRetest({ results: { pushUpsMax: 14, squats60s: null, plankSec: 35 }, now: day(12, 30) }, database)

    const retest = await getLatestRetest(database)
    expect(retest?.previous).toEqual({ pushUpsMax: 3, squats60s: null, plankSec: 25 })
    expect(retest?.toProgram.slug).toBe('intermediate_3x')
    expect((await database.userChainLevels.get('squat'))).toBeUndefined()
  })
})

describe('saveRetest refuses results that do not match the selection (exercise types spec AC23)', () => {
  const onboardOn = async (types: ExerciseType[], results: PlacementResults) => {
    const database = freshDb()
    await saveOnboarding({ results, assignment: assignProgram(results, catalog, types), now: assigned, types }, database)
    return database
  }

  it.each([
    ['no result at all', { pushUpsMax: null, squats60s: null, plankSec: null }],
    ['a test for an unselected type', { pushUpsMax: 14, squats60s: 30, plankSec: 35 }],
    ['a selected test missing', { pushUpsMax: 14, squats60s: null, plankSec: null }],
  ])('%s: throws and saves nothing', async (_name, results) => {
    const database = await onboardOn(['push', 'plank'], { pushUpsMax: 3, squats60s: null, plankSec: 25 })
    const rows = await database.placementResults.count()
    await expect(saveRetest({ results, now: day(12, 30) }, database)).rejects.toBeInstanceOf(StaleSelectionError)
    expect(await database.placementResults.count()).toBe(rows)
  })

  it('no tested type selected: throws', async () => {
    const none = { pushUpsMax: null, squats60s: null, plankSec: null }
    const database = await onboardOn(['pull'], none)
    await expect(saveRetest({ results: none, now: day(12, 30) }, database)).rejects.toBeInstanceOf(StaleSelectionError)
  })
})


// Choose individual exercises spec AC23, plan decision 11.
describe('saveRetest with picks', () => {
  it('Push picked as Push-up: takes the push-ups test, saves it, and leaves the push level alone', async () => {
    const database = freshDb()
    const first = { pushUpsMax: 3, squats60s: null, plankSec: 25 }
    const types: ExerciseType[] = ['push', 'plank']
    const picks = ['push_up']
    await saveOnboarding(
      { results: first, assignment: assignProgram(first, catalog, types, picks), now: assigned, types, picks },
      database,
    )
    const pushBefore = await database.userChainLevels.get('push')
    expect(pushBefore).toBeDefined()
    const now = day(12, 30)
    await saveRetest({ results: { pushUpsMax: 30, squats60s: null, plankSec: 35 }, now }, database)

    const latest = await database.placementResults.orderBy('takenAt').last()
    expect(latest).toMatchObject({ pushUpsMax: 30, squats60s: null, plankSec: 35, takenAt: now.toISOString() })
    expect(latest?.retest?.raised.some((r) => r.chain === 'push')).toBe(false)
    expect(await database.userChainLevels.get('push')).toEqual(pushBefore)
  })

  it('Push picked as Knee Push-up: a form with push-ups is refused and nothing is written', async () => {
    const database = freshDb()
    const first = { pushUpsMax: null, squats60s: null, plankSec: 25 }
    const types: ExerciseType[] = ['push', 'plank']
    const picks = ['knee_push_up']
    await saveOnboarding(
      {
        results: first,
        assignment: assignProgram(first, catalog, types, picks),
        now: assigned,
        types,
        picks,
        exerciseResults: { knee_push_up: 20 },
      },
      database,
    )
    const rows = await database.placementResults.count()
    const levels = await database.userChainLevels.toArray()
    await expect(
      saveRetest({ results: { pushUpsMax: 14, squats60s: null, plankSec: 35 }, now: day(12, 30) }, database),
    ).rejects.toBeInstanceOf(StaleSelectionError)
    expect(await database.placementResults.count()).toBe(rows)
    expect(await database.userChainLevels.toArray()).toEqual(levels)
  })
})
