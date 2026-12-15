import { afterEach, describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { PlainFitDb } from './db'
import { equipmentIn, getExerciseTypes, getSelectionTestState, saveExerciseTypes, StaleSelectionError } from './exerciseTypesRepository'
import { saveOnboarding } from './onboardingRepository'
import { startSession } from './workoutRepository'
import { ALL_TYPES, type ExerciseType } from '../domain/exerciseTypes'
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

const onboardedAt = new Date('2026-12-01T09:00:00.000Z')
const now = new Date('2026-12-03T09:00:00.000Z')
const NONE: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }
const WITHOUT_PUSH = ALL_TYPES.filter((t) => t !== 'push')

/** Intermediate (squats 30, plank 60, and push 10 when Push is selected). */
async function onboard(types: ExerciseType[] = [...ALL_TYPES]) {
  const database = freshDb()
  const results: PlacementResults = {
    pushUpsMax: types.includes('push') ? 10 : null,
    squats60s: 30,
    plankSec: 60,
  }
  await saveOnboarding(
    { results, assignment: assignProgram(results, catalog, types), now: onboardedAt, types },
    database,
  )
  return database
}

const levelMap = async (database: PlainFitDb) =>
  Object.fromEntries((await database.userChainLevels.toArray()).map((l) => [l.chain, l.level]))

describe('getExerciseTypes', () => {
  it('reads all types without a saved selection (exercise types spec AC28)', async () => {
    expect(await getExerciseTypes(freshDb())).toEqual(ALL_TYPES)
  })
})

describe('saveExerciseTypes (exercise types spec AC16-AC20)', () => {
  it('AC16, AC27: saves without tests; the program, next day and levels stay; it survives a reopen', async () => {
    const database = await onboard()
    const programBefore = await database.userPrograms.toCollection().first()
    const levelsBefore = await levelMap(database)

    await saveExerciseTypes({ equipment: [], types: WITHOUT_PUSH, tests: [], results: NONE, now }, database)

    expect(await database.userPrograms.toCollection().first()).toEqual(programBefore)
    expect(await levelMap(database)).toEqual(levelsBefore)
    const reopened = freshDb(database.name)
    expect(await getExerciseTypes(reopened)).toEqual(WITHOUT_PUSH)
    // AC29: queued for sync.
    expect((await reopened.syncOutbox.toArray()).some((e) => e.table === 'userExerciseTypes')).toBe(true)
  })

  it('AC17: a newly added tested type saves its test and level, and the next workout starts at 65%', async () => {
    const database = await onboard(WITHOUT_PUSH)
    expect((await levelMap(database)).push).toBeUndefined()

    await saveExerciseTypes(
      { types: [...ALL_TYPES], equipment: [], tests: ['push-ups'], results: { ...NONE, pushUpsMax: 14 }, now },
      database,
    )

    const added = await database.placementResults.orderBy('takenAt').last()
    expect(added).toMatchObject({ pushUpsMax: 14, squats60s: null, plankSec: null, addedType: true, takenAt: now.toISOString() })
    expect(await database.userChainLevels.get('push')).toEqual({ chain: 'push', level: 4, updatedAt: now.toISOString() })
    expect((await database.userPrograms.toCollection().first())?.programSlug).toBe('intermediate_3x')

    // Workout A starts with Push-up at floor(14 × 65%) = 9, inside 8-12.
    const sessionId = await startSession(new Date('2026-12-04T09:00:00.000Z'), database)
    const session = await database.workoutSessions.get(sessionId)
    expect(session?.plan[0]).toMatchObject({ chain: 'push', exerciseSlug: 'push_up', target: 9 })
  })

  it('AC18: unchecking keeps the level; checking again restores it with no test', async () => {
    const database = await onboard()
    await saveExerciseTypes({ equipment: [], types: WITHOUT_PUSH, tests: [], results: NONE, now }, database)
    expect((await levelMap(database)).push).toBe(4)
    const placements = await database.placementResults.count()

    await saveExerciseTypes({ equipment: [], types: [...ALL_TYPES], tests: [], results: NONE, now }, database)
    expect((await levelMap(database)).push).toBe(4)
    expect(await database.placementResults.count()).toBe(placements)
  })

  it('AC19: an untested type the workouts now use gets its default level', async () => {
    const database = await onboard(['push', 'squat', 'plank', 'pull'])
    expect((await levelMap(database)).calves).toBeUndefined()
    await saveExerciseTypes({ equipment: [], types: ['push', 'squat', 'calves', 'pull', 'plank'], tests: [], results: NONE, now }, database)
    expect((await levelMap(database)).calves).toBe(2)
  })

  it('AC19: a type the workouts don\'t use gets no level', async () => {
    // Beginner: Shoulders isn't in its workouts while Pull fills both days.
    const database = freshDb()
    const results = { pushUpsMax: null, squats60s: null, plankSec: null }
    await saveOnboarding(
      { results, assignment: assignProgram(results, catalog, ['pull']), now: onboardedAt, types: ['pull'] },
      database,
    )
    await saveExerciseTypes({ equipment: [], types: ['shoulder', 'pull'], tests: [], results: NONE, now }, database)
    expect(await levelMap(database)).toEqual({ pull: 1 })
  })

  it.each([
    ['a missing test for a new tested type', WITHOUT_PUSH, [...ALL_TYPES], [], NONE],
    ['a test for a type that already has a level', ALL_TYPES, [...ALL_TYPES], ['push-ups'], { ...NONE, pushUpsMax: 20 }],
    ['a result without its test', ALL_TYPES, [...ALL_TYPES], [], { ...NONE, squats60s: 40 }],
  ] as const)('AC18, AC20: a stale form (%s) throws and writes nothing', async (_name, before, types, tests, results) => {
    const database = await onboard([...before])
    const levels = await levelMap(database)
    const outboxBefore = await database.syncOutbox.count()
    await expect(
      saveExerciseTypes({ equipment: [], types: [...types], tests: [...tests], results, now }, database),
    ).rejects.toBeInstanceOf(StaleSelectionError)
    expect(await levelMap(database)).toEqual(levels)
    expect(await database.syncOutbox.count()).toBe(outboxBefore)
    expect(await getExerciseTypes(database)).toEqual(before.length === ALL_TYPES.length ? ALL_TYPES : before)
  })

  it('AC2: refuses a selection with only Finishers', async () => {
    const database = await onboard()
    await expect(
      saveExerciseTypes({ equipment: [], types: ['finishers'], tests: [], results: NONE, now }, database),
    ).rejects.toThrow()
  })

  it('throws without a program', async () => {
    await expect(
      saveExerciseTypes({ equipment: [], types: ['pull'], tests: [], results: NONE, now }, freshDb()),
    ).rejects.toThrow()
  })
})

describe('the pull-up bar on the selection (pull-up bar spec AC6, AC8, AC13, AC16)', () => {
  it('saves the bar on its own, survives a reopen, and queues one selection change', async () => {
    const database = await onboard()
    await database.syncOutbox.clear()
    const levelsBefore = await database.userChainLevels.toArray()

    await saveExerciseTypes({ equipment: ['pull_up_bar'], types: [...ALL_TYPES], tests: [], results: NONE, now }, database)

    const reopened = freshDb(database.name)
    expect(await equipmentIn(reopened)).toEqual({ equipment: ['pull_up_bar'], equipmentChangedAt: now.toISOString() })
    expect(await getExerciseTypes(reopened)).toEqual(ALL_TYPES)
    expect(await reopened.userChainLevels.toArray()).toEqual(levelsBefore)
    expect((await reopened.syncOutbox.toArray()).map((e) => e.table)).toEqual(['userExerciseTypes'])
  })

  it('keeps the change time when a save leaves the equipment as it was', async () => {
    const database = await onboard()
    await saveExerciseTypes({ equipment: ['pull_up_bar'], types: [...ALL_TYPES], tests: [], results: NONE, now }, database)
    const later = new Date('2026-12-05T09:00:00.000Z')
    await saveExerciseTypes({ equipment: ['pull_up_bar'], types: WITHOUT_PUSH, tests: [], results: NONE, now: later }, database)
    expect((await equipmentIn(database)).equipmentChangedAt).toBe(now.toISOString())
    await saveExerciseTypes({ equipment: [], types: WITHOUT_PUSH, tests: [], results: NONE, now: later }, database)
    expect(await equipmentIn(database)).toEqual({ equipment: [], equipmentChangedAt: later.toISOString() })
  })

  it('reads no equipment, never changed, from no row or a row saved before the bar', async () => {
    expect(await equipmentIn(freshDb())).toEqual({ equipment: [], equipmentChangedAt: null })
    const database = freshDb()
    await database.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    expect(await equipmentIn(database)).toEqual({ equipment: [], equipmentChangedAt: null })
  })

  it('writes nothing when the save fails', async () => {
    const database = await onboard()
    await expect(
      saveExerciseTypes({ equipment: ['pull_up_bar'], types: ['finishers'], tests: [], results: NONE, now }, database),
    ).rejects.toThrow()
    expect(await equipmentIn(database)).toEqual({ equipment: [], equipmentChangedAt: null })
  })
})

// Choose individual exercises spec AC7, AC8, AC21, AC22.
describe('saveExerciseTypes with picks', () => {
  const pickInput = (over: Partial<Parameters<typeof saveExerciseTypes>[0]> = {}) => ({
    types: [...ALL_TYPES],
    equipment: [],
    tests: [],
    results: NONE,
    now,
    picks: ['knee_push_up'],
    exerciseTests: ['knee_push_up'],
    exerciseResults: { knee_push_up: 20 },
    ...over,
  })

  it('saves the picks and the exercise test; a re-pick later needs no test', async () => {
    const database = await onboard()
    await saveExerciseTypes(pickInput(), database)
    expect((await database.userExerciseTypes.get('selection'))?.picks).toEqual(['knee_push_up'])
    expect((await database.exerciseTestResults.toArray()).map((r) => [r.exerciseSlug, r.result, r.takenAt])).toEqual([
      ['knee_push_up', 20, now.toISOString()],
    ])
    expect(await getSelectionTestState(database)).toEqual({
      takenSteps: ['push-ups', 'squats', 'plank'],
      testedExercises: ['knee_push_up'],
    })
    // Back to Automatic, then picked again: no new test.
    await saveExerciseTypes(pickInput({ picks: [], exerciseTests: [], exerciseResults: {} }), database)
    await saveExerciseTypes(pickInput({ exerciseTests: [], exerciseResults: {} }), database)
    expect(await database.exerciseTestResults.count()).toBe(1)
  })

  it('a picked type keeps its stored level (AC16, AC21)', async () => {
    const database = await onboard()
    const before = await levelMap(database)
    await saveExerciseTypes(pickInput(), database)
    expect(await levelMap(database)).toEqual(before)
  })

  it('refuses tests that are not the ones the selection needs, writing nothing', async () => {
    const database = await onboard()
    await expect(saveExerciseTypes(pickInput({ exerciseTests: [], exerciseResults: {} }), database)).rejects.toBeInstanceOf(
      StaleSelectionError,
    )
    await expect(
      saveExerciseTypes(pickInput({ picks: ['push_up'], exerciseTests: ['push_up'], exerciseResults: { push_up: 3 } }), database),
    ).rejects.toBeInstanceOf(StaleSelectionError)
    expect((await database.userExerciseTypes.get('selection'))?.picks ?? []).toEqual([])
    expect(await database.exerciseTestResults.count()).toBe(0)
  })

  it('refuses only bar picks without the bar (plan decision 5)', async () => {
    const database = await onboard()
    await expect(
      saveExerciseTypes(pickInput({ types: ['pull'], picks: ['pull_up'], exerciseTests: [], exerciseResults: {} }), database),
    ).rejects.toThrow('Not a valid selection')
  })
})
