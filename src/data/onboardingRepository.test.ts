import { afterEach, describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { PlainFitDb } from './db'
import { getOnboardingExerciseTests, getSavedProgram, saveOnboarding } from './onboardingRepository'
import { ALL_TYPES } from '../domain/exerciseTypes'
import { assignProgram } from '../domain/placement'

const now = new Date('2026-12-03T09:00:00.000Z')
const opened: PlainFitDb[] = []

function freshDb(name = `test-${crypto.randomUUID()}`) {
  const database = new PlainFitDb(name)
  opened.push(database)
  return database
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.delete()))
})

const beginner = { pushUpsMax: 3, squats60s: 25, plankSec: 40 }
const intermediate = { pushUpsMax: 10, squats60s: 30, plankSec: 60 }

describe('onboardingRepository', () => {
  it("after a sync merge, returns the current program's newest test, not a newer one for another program (auth plan)", async () => {
    const database = freshDb()
    await saveOnboarding({ results: beginner, assignment: assignProgram(beginner, catalog), now }, database)
    await database.placementResults.add({
      id: crypto.randomUUID(), ...intermediate, takenAt: new Date('2026-12-04T09:00:00.000Z').toISOString(),
    })
    expect((await getSavedProgram(database))?.placementResult).toEqual(beginner)
  })

  it('returns null on a fresh install', async () => {
    expect(await getSavedProgram(freshDb())).toBeNull()
  })

  it('saves the placement result, program and chain levels (spec AC23)', async () => {
    const database = freshDb()
    const assignment = assignProgram(beginner, catalog)
    await saveOnboarding({ results: beginner, assignment, now }, database)

    const [result] = await database.placementResults.toArray()
    expect(result).toMatchObject({ ...beginner, takenAt: now.toISOString() })
    expect(result?.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await database.userPrograms.toArray()).toEqual([
      expect.objectContaining({ programSlug: 'beginner_3x', startedAt: now.toISOString(), nextDayCode: 'A' }),
    ])
    expect(await database.userChainLevels.count()).toBe(assignment.chainLevels.length)

    const saved = await getSavedProgram(database)
    expect(saved?.program.name).toBe('Beginner Full Body')
    expect(saved?.placementResult).toEqual(beginner)
    expect(saved?.nextDayCode).toBe('A')
    expect(saved?.startedAt).toBe(now.toISOString())
    expect(saved?.chainLevels).toEqual(expect.arrayContaining(assignment.chainLevels))
  })

  it('survives closing and reopening the database (spec AC31)', async () => {
    const name = `test-${crypto.randomUUID()}`
    const first = freshDb(name)
    await saveOnboarding(
      { results: beginner, assignment: assignProgram(beginner, catalog), now },
      first,
    )
    first.close()
    const reopened = freshDb(name)
    expect((await getSavedProgram(reopened))?.program.slug).toBe('beginner_3x')
  })

  it('writes nothing when any part of the save fails', async () => {
    const database = freshDb()
    const assignment = assignProgram(beginner, catalog)
    const broken = {
      ...assignment,
      // The same chain twice violates the primary key, failing the last write.
      chainLevels: [...assignment.chainLevels, { chain: 'push', level: 1 }],
    }
    await expect(saveOnboarding({ results: beginner, assignment: broken, now }, database)).rejects.toThrow()
    expect(await database.placementResults.count()).toBe(0)
    expect(await database.userPrograms.count()).toBe(0)
    expect(await database.userChainLevels.count()).toBe(0)
  })

  it('replaces an earlier program and its chain levels on a second save', async () => {
    const database = freshDb()
    await saveOnboarding(
      { results: beginner, assignment: assignProgram(beginner, catalog), now },
      database,
    )
    const later = new Date('2027-01-07T09:00:00.000Z')
    const second = assignProgram(intermediate, catalog)
    await saveOnboarding({ results: intermediate, assignment: second, now: later }, database)

    expect(await database.userPrograms.count()).toBe(1)
    const saved = await getSavedProgram(database)
    expect(saved?.program.slug).toBe('intermediate_3x')
    expect(saved?.placementResult).toEqual(intermediate)
    expect(saved?.chainLevels).toHaveLength(second.chainLevels.length)
    expect(saved?.chainLevels).toEqual(expect.arrayContaining(second.chainLevels))
  })
})

describe('onboardingRepository with exercise types (exercise types spec AC8, AC28)', () => {
  it('saves the selection and the tests taken, with null for the others', async () => {
    const database = freshDb()
    const results = { pushUpsMax: 12, squats60s: null, plankSec: null }
    await saveOnboarding(
      { results, assignment: assignProgram(results, catalog, ['push', 'pull']), now, types: ['pull', 'push'] },
      database,
    )
    const saved = await getSavedProgram(database)
    expect(saved?.exerciseTypes).toEqual(['push', 'pull'])
    expect(saved?.placementResult).toEqual(results)
    expect(saved?.chainLevels.map((c) => c.chain).toSorted()).toEqual(['pull', 'push'])
    expect(await database.placementResults.toCollection().first()).toMatchObject({ squats60s: null, plankSec: null })
  })

  it('all types writes no selection row, and reads as all types', async () => {
    const database = freshDb()
    await saveOnboarding({ results: beginner, assignment: assignProgram(beginner, catalog), now }, database)
    expect(await database.userExerciseTypes.count()).toBe(0)
    expect((await getSavedProgram(database))?.exerciseTypes).toEqual(ALL_TYPES)
  })

  it('a fresh default onboarding over an earlier selection replaces it with all types, never a delete', async () => {
    const database = freshDb()
    const results = { pushUpsMax: null, squats60s: null, plankSec: null }
    await saveOnboarding({ results, assignment: assignProgram(results, catalog, ['pull']), now, types: ['pull'] }, database)
    await saveOnboarding({ results: beginner, assignment: assignProgram(beginner, catalog), now }, database)
    expect(await database.userExerciseTypes.toArray()).toEqual([
      { key: 'selection', types: ALL_TYPES, equipment: [], equipmentChangedAt: null, picks: [] },
    ])
  })
})

describe('onboardingRepository with a pull-up bar (pull-up bar spec AC6)', () => {
  it('all types plus the bar writes the row with the equipment', async () => {
    const database = freshDb()
    await saveOnboarding(
      { results: beginner, assignment: assignProgram(beginner, catalog), now, equipment: ['pull_up_bar'] },
      database,
    )
    expect(await database.userExerciseTypes.toArray()).toEqual([
      { key: 'selection', types: ALL_TYPES, equipment: ['pull_up_bar'], equipmentChangedAt: now.toISOString(), picks: [] },
    ])
    expect((await getSavedProgram(database))?.equipment).toEqual(['pull_up_bar'])
  })

  it('all types and no bar writes no row and reads no equipment', async () => {
    const database = freshDb()
    await saveOnboarding({ results: beginner, assignment: assignProgram(beginner, catalog), now, equipment: [] }, database)
    expect(await database.userExerciseTypes.count()).toBe(0)
    expect((await getSavedProgram(database))?.equipment).toEqual([])
  })
})

// Choose individual exercises spec AC7, AC8, AC11.
describe('onboardingRepository with picks', () => {
  const NONE = { pushUpsMax: null, squats60s: null, plankSec: null }

  it('writes the picks and each exercise test with the placement time; reads them back in screen order', async () => {
    const database = freshDb()
    const picks = ['superman', 'knee_push_up']
    await saveOnboarding(
      {
        results: NONE,
        assignment: assignProgram(NONE, catalog, ['push', 'pull'], picks),
        now,
        types: ['push', 'pull'],
        picks,
        exerciseResults: { superman: 0, knee_push_up: 20 },
      },
      database,
    )
    expect((await database.userExerciseTypes.get('selection'))?.picks).toEqual(['knee_push_up', 'superman'])
    expect((await getSavedProgram(database))?.picks).toEqual(['knee_push_up', 'superman'])
    expect((await getOnboardingExerciseTests(database)).map((r) => [r.exerciseSlug, r.result, r.takenAt])).toEqual([
      ['knee_push_up', 20, now.toISOString()],
      ['superman', 0, now.toISOString()],
    ])
  })

  it('refuses a selection that is only a bar pick without the bar, writing nothing', async () => {
    const database = freshDb()
    await expect(
      saveOnboarding(
        { results: NONE, assignment: assignProgram(NONE, catalog, ['pull'], ['pull_up']), now, types: ['pull'], picks: ['pull_up'] },
        database,
      ),
    ).rejects.toThrow()
    expect(await database.userPrograms.count()).toBe(0)
    expect(await database.exerciseTestResults.count()).toBe(0)
  })

  it.each([
    ['a needed result missing', {}],
    ['a result for an exercise that was not picked', { knee_push_up: 20, superman: 0 }],
    ['a result for a slug outside the catalog', { knee_push_up: 20, not_an_exercise: 5 }],
  ])('refuses %s, writing nothing', async (_name, exerciseResults) => {
    const database = freshDb()
    const picks = ['knee_push_up']
    await expect(
      saveOnboarding(
        {
          results: NONE,
          assignment: assignProgram(NONE, catalog, ['push', 'pull'], picks),
          now,
          types: ['push', 'pull'],
          picks,
          exerciseResults,
        },
        database,
      ),
    ).rejects.toThrow()
    expect(await database.userPrograms.count()).toBe(0)
    expect(await database.exerciseTestResults.count()).toBe(0)
  })

  it('AC24: picks and exercise tests survive closing and reopening the database', async () => {
    const name = `test-${crypto.randomUUID()}`
    const first = freshDb(name)
    const picks = ['knee_push_up']
    await saveOnboarding(
      {
        results: NONE,
        assignment: assignProgram(NONE, catalog, ['push', 'pull'], picks),
        now,
        types: ['push', 'pull'],
        picks,
        exerciseResults: { knee_push_up: 20 },
      },
      first,
    )
    first.close()
    const reopened = freshDb(name)
    expect((await getSavedProgram(reopened))?.picks).toEqual(['knee_push_up'])
    expect((await getOnboardingExerciseTests(reopened)).map((r) => [r.exerciseSlug, r.result])).toEqual([
      ['knee_push_up', 20],
    ])
  })

  it('reads no exercise tests without a program', async () => {
    expect(await getOnboardingExerciseTests(freshDb())).toEqual([])
  })
})
