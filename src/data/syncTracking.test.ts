import { Dexie } from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from './catalog'
import { PlainFitDb, type OutboxEntry } from './db'
import { saveOnboarding } from './onboardingRepository'
import { onOutboxChanged } from './syncTracking'
import { endSession, logSet, startSession } from './workoutRepository'
import { assignProgram, type PlacementResults } from '../domain/placement'

const opened: Dexie[] = []
const track = <T extends Dexie>(d: T) => (opened.push(d), d)

afterEach(async () => {
  vi.useRealTimers()
  for (const d of opened.splice(0)) {
    d.close()
    await Dexie.delete(d.name)
  }
})

const P1: PlacementResults = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const freshName = () => `test-${crypto.randomUUID()}`
const outbox = (d: PlainFitDb) => d.syncOutbox.toArray()
const keysIn = (entries: OutboxEntry[], table: OutboxEntry['table']) =>
  entries.filter((e) => e.table === table).map((e) => e.key).toSorted()

describe('outbox tracking (auth plan; AC12, AC16, AC17)', () => {
  it('records add, put, update, delete and bulkPut with the key and the time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
    const d = track(new PlainFitDb(freshName()))
    await d.userChainLevels.add({ chain: 'push', level: 3, updatedAt: 'x' })
    await d.userChainLevels.put({ chain: 'squat', level: 2, updatedAt: 'x' })
    await d.userChainLevels.bulkPut([{ chain: 'plank', level: 2, updatedAt: 'x' }])
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
    await d.userChainLevels.update('push', { level: 4 })
    await d.userChainLevels.delete('squat')

    const entries = await outbox(d)
    expect(keysIn(entries, 'userChainLevels')).toEqual(['plank', 'push', 'squat'])
    const at = Object.fromEntries(entries.map((e) => [e.key, e.modifiedAt]))
    expect(at).toEqual({
      plank: '2026-12-03T09:00:00.000Z',
      push: '2026-12-03T10:00:00.000Z',
      squat: '2026-12-03T10:00:00.000Z',
    })
  })

  it('records every key a clear() removes', async () => {
    const d = track(new PlainFitDb(freshName()))
    await d.userChainLevels.bulkAdd([
      { chain: 'push', level: 3, updatedAt: 'x' },
      { chain: 'squat', level: 2, updatedAt: 'x' },
    ])
    await d.syncOutbox.clear()
    await d.userChainLevels.clear()
    expect(keysIn(await outbox(d), 'userChainLevels')).toEqual(['push', 'squat'])
  })

  it('tracks the repository writes: onboarding, a workout and its end, including a deleted empty one', async () => {
    const d = track(new PlainFitDb(freshName()))
    await saveOnboarding({ results: P1, assignment: assignProgram(P1, catalog), now: new Date('2026-12-01T08:00:00Z') }, d)
    let entries = await outbox(d)
    expect(keysIn(entries, 'placementResults')).toHaveLength(1)
    expect(keysIn(entries, 'userPrograms')).toHaveLength(1)
    expect(keysIn(entries, 'userChainLevels')).toEqual(
      assignProgram(P1, catalog).chainLevels.map((c) => c.chain).toSorted(),
    )

    const id = await startSession(new Date('2026-12-01T09:00:00Z'), d)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, new Date('2026-12-01T09:05:00Z'), d)
    await endSession(id, new Date('2026-12-01T09:30:00Z'), d)
    entries = await outbox(d)
    expect(keysIn(entries, 'workoutSessions')).toEqual([id])
    expect(keysIn(entries, 'sets')).toHaveLength(1)

    // An empty workout is deleted on end; the delete is recorded too.
    const empty = await startSession(new Date('2026-12-03T09:00:00Z'), d)
    await d.syncOutbox.clear()
    await endSession(empty, new Date('2026-12-03T09:01:00Z'), d)
    expect(await d.workoutSessions.get(empty)).toBeUndefined()
    expect(keysIn(await outbox(d), 'workoutSessions')).toEqual([empty])
  })

  it('leaves no entry when the transaction fails', async () => {
    const d = track(new PlainFitDb(freshName()))
    await expect(
      d.transaction('rw', [d.userChainLevels], async () => {
        await d.userChainLevels.add({ chain: 'push', level: 3, updatedAt: 'x' })
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(await outbox(d)).toEqual([])
  })

  it('does not track the sound setting or the untracked connection', async () => {
    const name = freshName()
    const d = track(new PlainFitDb(name))
    const untracked = track(new PlainFitDb(name, { tracked: false }))
    await d.settings.put({ key: 'sound', value: false })
    await untracked.userChainLevels.put({ chain: 'push', level: 3, updatedAt: 'x' })
    expect(await outbox(d)).toEqual([])
    expect(await d.userChainLevels.get('push')).toMatchObject({ level: 3 })
  })

  it('tells listeners only after a commit', async () => {
    const d = track(new PlainFitDb(freshName()))
    const listener = vi.fn()
    const stop = onOutboxChanged(listener)
    await expect(
      d.transaction('rw', [d.userChainLevels], async () => {
        await d.userChainLevels.add({ chain: 'push', level: 3, updatedAt: 'x' })
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(listener).not.toHaveBeenCalled()
    await d.userChainLevels.add({ chain: 'push', level: 3, updatedAt: 'x' })
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
  })

  it('the version 3 upgrade queues every existing row', async () => {
    const name = freshName()
    // A version-2 database with a guest's data, as milestone 4 left it.
    const v2 = track(new Dexie(name))
    v2.version(1).stores({ placementResults: 'id, takenAt', userPrograms: 'id', userChainLevels: 'chain' })
    v2.version(2).stores({ workoutSessions: 'id, status, endedAt', sets: 'id, sessionId, createdAt', settings: 'key' })
    await v2.table('placementResults').add({ id: 'p1', pushUpsMax: 3, squats60s: 15, plankSec: 25, takenAt: 't' })
    await v2.table('userPrograms').add({ id: 'u1', programSlug: 'beginner_3x', startedAt: 't', nextDayCode: 'A' })
    await v2.table('userChainLevels').add({ chain: 'push', level: 3, updatedAt: 't' })
    await v2.table('workoutSessions').add({ id: 's1', status: 'ended', endedAt: 't' })
    await v2.table('sets').add({ id: 'x1', sessionId: 's1', createdAt: 't' })
    await v2.table('settings').add({ key: 'sound', value: true })
    v2.close()

    const d = track(new PlainFitDb(name))
    const entries = await outbox(d)
    expect(entries.map((e) => `${e.table}:${e.key}`).toSorted()).toEqual([
      'placementResults:p1',
      'sets:x1',
      'userChainLevels:push',
      'userPrograms:u1',
      'workoutSessions:s1',
    ])
  })

  // Exercise types plan: version 4 adds the selection store. A version-2
  // database goes straight to 4 (milestone 5 never shipped), so the version 3
  // upgrade must not touch the new store.
  it('a version 2 database upgrades straight to the latest version with its data, and no selection', async () => {
    const name = freshName()
    const v2 = track(new Dexie(name))
    v2.version(1).stores({ placementResults: 'id, takenAt', userPrograms: 'id', userChainLevels: 'chain' })
    v2.version(2).stores({ workoutSessions: 'id, status, endedAt', sets: 'id, sessionId, createdAt', settings: 'key' })
    await v2.table('userPrograms').add({ id: 'u1', programSlug: 'beginner_3x', startedAt: 't', nextDayCode: 'B' })
    await v2.table('userChainLevels').add({ chain: 'push', level: 3, updatedAt: 't' })
    v2.close()

    const d = track(new PlainFitDb(name))
    expect(d.verno).toBe(6)
    expect(await d.userPrograms.get('u1')).toMatchObject({ nextDayCode: 'B' })
    expect(await d.userChainLevels.get('push')).toMatchObject({ level: 3 })
    expect(await d.userExerciseTypes.count()).toBe(0)
    expect((await outbox(d)).some((e) => e.table === 'userExerciseTypes')).toBe(false)
  })

  it('a version 3 database upgrades to the latest version with its data and outbox intact', async () => {
    const name = freshName()
    const v3 = track(new Dexie(name))
    v3.version(1).stores({ placementResults: 'id, takenAt', userPrograms: 'id', userChainLevels: 'chain' })
    v3.version(2).stores({ workoutSessions: 'id, status, endedAt', sets: 'id, sessionId, createdAt', settings: 'key' })
    v3.version(3).stores({ syncOutbox: '[table+key], modifiedAt', syncState: 'key' })
    await v3.table('userChainLevels').add({ chain: 'squat', level: 2, updatedAt: 't' })
    const pending: OutboxEntry = { table: 'userChainLevels', key: 'squat', modifiedAt: 't', rev: 'r1' }
    await v3.table('syncOutbox').add(pending)
    v3.close()

    const d = track(new PlainFitDb(name))
    expect(d.verno).toBe(6)
    expect(await d.userChainLevels.get('squat')).toMatchObject({ level: 2 })
    expect(await outbox(d)).toEqual([pending])
    expect(await d.userExerciseTypes.count()).toBe(0)
  })

  it('queues a write to the selection (exercise types spec AC29)', async () => {
    const d = track(new PlainFitDb(freshName()))
    await d.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    expect(keysIn(await outbox(d), 'userExerciseTypes')).toEqual(['selection'])
  })

  // Hebrew language support plan: version 5 adds the language choice store.
  it('a version 4 database upgrades to 5 with its data and outbox, and no language choice (spec AC4)', async () => {
    const name = freshName()
    const v4 = track(new Dexie(name))
    v4.version(1).stores({ placementResults: 'id, takenAt', userPrograms: 'id', userChainLevels: 'chain' })
    v4.version(2).stores({ workoutSessions: 'id, status, endedAt', sets: 'id, sessionId, createdAt', settings: 'key' })
    v4.version(3).stores({ syncOutbox: '[table+key], modifiedAt', syncState: 'key' })
    v4.version(4).stores({ userExerciseTypes: 'key' })
    await v4.table('userExerciseTypes').put({ key: 'selection', types: ['pull'] })
    await v4.table('settings').put({ key: 'sound', value: false })
    const pending: OutboxEntry = { table: 'userExerciseTypes', key: 'selection', modifiedAt: 't', rev: 'r1' }
    await v4.table('syncOutbox').add(pending)
    v4.close()

    const d = track(new PlainFitDb(name))
    expect(d.verno).toBe(6)
    expect(await d.userExerciseTypes.get('selection')).toMatchObject({ types: ['pull'] })
    expect(await d.settings.get('sound')).toEqual({ key: 'sound', value: false })
    expect(await outbox(d)).toEqual([pending])
    expect(await d.userLanguage.count()).toBe(0)
  })

  // Choose individual exercises plan: version 6 adds the exercise test results.
  it('a version 5 database upgrades to 6 with its data and outbox, no exercise tests, and queues new ones', async () => {
    const name = freshName()
    const v5 = track(new Dexie(name))
    v5.version(1).stores({ placementResults: 'id, takenAt', userPrograms: 'id', userChainLevels: 'chain' })
    v5.version(2).stores({ workoutSessions: 'id, status, endedAt', sets: 'id, sessionId, createdAt', settings: 'key' })
    v5.version(3).stores({ syncOutbox: '[table+key], modifiedAt', syncState: 'key' })
    v5.version(4).stores({ userExerciseTypes: 'key' })
    v5.version(5).stores({ userLanguage: 'key' })
    await v5.table('userExerciseTypes').put({ key: 'selection', types: ['pull'], equipment: [], equipmentChangedAt: null })
    const pending: OutboxEntry = { table: 'userExerciseTypes', key: 'selection', modifiedAt: 't', rev: 'r1' }
    await v5.table('syncOutbox').add(pending)
    v5.close()

    const d = track(new PlainFitDb(name))
    expect(d.verno).toBe(6)
    expect(await d.userExerciseTypes.get('selection')).toEqual({ key: 'selection', types: ['pull'], equipment: [], equipmentChangedAt: null })
    expect(await outbox(d)).toEqual([pending])
    expect(await d.exerciseTestResults.count()).toBe(0)
    await d.exerciseTestResults.add({ id: 'e1', exerciseSlug: 'superman', result: 12, takenAt: 't' })
    expect(keysIn(await outbox(d), 'exerciseTestResults')).toEqual(['e1'])
  })

  it('queues a write to the language choice, not to the device setting (Hebrew language support spec AC22)', async () => {
    const d = track(new PlainFitDb(freshName()))
    await d.userLanguage.put({ key: 'language', language: 'he' })
    await d.settings.put({ key: 'language', value: 'he' })
    expect(keysIn(await outbox(d), 'userLanguage')).toEqual(['language'])
    expect((await outbox(d)).map((e) => e.table)).toEqual(['userLanguage'])
  })
})
