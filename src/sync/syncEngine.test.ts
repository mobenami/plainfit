import { Dexie } from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from '../data/catalog'
import { PlainFitDb } from '../data/db'
import { getHistory } from '../data/historyRepository'
import { getSavedProgram, saveOnboarding } from '../data/onboardingRepository'
import { countPendingChanges, getSyncState } from '../data/syncRepository'
import { endSession, getActiveSession, logSet, startSession } from '../data/workoutRepository'
import { getExerciseTypes, saveExerciseTypes } from '../data/exerciseTypesRepository'
import { adoptAccountLanguage, getDeviceLanguage, saveLanguage } from '../data/languageRepository'
import { ALL_TYPES } from '../domain/exerciseTypes'
import { assignProgram, type PlacementResults } from '../domain/placement'
import { FakeServer } from '../test/fakeServer'
import { DownloadFailedError } from './remote'
import { createSyncEngine, PAGE_SIZE } from './syncEngine'
import { getSyncStatus, onSyncEvent, setSyncStatus } from './syncStatus'

const opened: Dexie[] = []

afterEach(async () => {
  vi.useRealTimers()
  setSyncStatus({ state: 'idle', pending: 0 })
  for (const d of opened.splice(0)) {
    d.close()
    await Dexie.delete(d.name)
  }
})

const P1: PlacementResults = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const P2: PlacementResults = { pushUpsMax: 10, squats60s: 35, plankSec: 60 }
const USER = 'user-a'

/** One device: its tracked and untracked connections and an engine signed in as `userId`. */
function device(server: FakeServer, userId = USER) {
  const name = `device-${crypto.randomUUID()}`
  const db = new PlainFitDb(name)
  const untracked = new PlainFitDb(name, { tracked: false })
  opened.push(db, untracked)
  let now = new Date('2026-12-03T12:00:00.000Z')
  const engine = createSyncEngine({ remote: async () => server.remote(userId), db, untracked, now: () => now })
  return { db, untracked, engine, setNow: (d: Date) => (now = d) }
}

async function onboard(db: PlainFitDb, results: PlacementResults, at: string) {
  await saveOnboarding({ results, assignment: assignProgram(results, catalog), now: new Date(at) }, db)
}

/** Starts the next workout, logs one set of the first exercise at its target and ends it. */
async function playWorkout(db: PlainFitDb, at: string) {
  const start = new Date(at)
  const id = await startSession(start, db)
  const session = await getActiveSession(db)
  const first = session!.session.plan[0]!
  await logSet({ sessionId: id, position: first.position, setNumber: 1, result: first.target }, start, db)
  await endSession(id, new Date(start.getTime() + 30 * 60_000), db)
  return id
}

const historyIds = async (db: PlainFitDb) => (await getHistory(db)).ended.map((e) => e.session.id)

describe('first sign-in (AC12-AC15)', () => {
  it('AC12: uploads a guest device to an empty account, each row exactly once', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await playWorkout(a.db, '2026-12-01T09:00:00.000Z')

    await a.engine.syncAfterSignIn(USER)
    expect(server.rows(USER, 'placementResults')).toHaveLength(1)
    expect(server.rows(USER, 'userPrograms')).toHaveLength(1)
    expect(server.rows(USER, 'workoutSessions')).toHaveLength(1)
    expect(server.rows(USER, 'sets')).toHaveLength(1)
    expect(await countPendingChanges(a.untracked)).toBe(0)

    const pushes = server.pushes.length
    await a.engine.sync()
    expect(server.pushes.length).toBe(pushes) // nothing left to send
    expect(server.rows(USER, 'sets')).toHaveLength(1)
  })

  it('AC13: a fresh device gets everything, with the same targets as the original device', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await playWorkout(a.db, '2026-12-01T09:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    await b.engine.syncAfterSignIn(USER)
    expect(await getSavedProgram(b.db)).toEqual(await getSavedProgram(a.db))
    expect(await historyIds(b.db)).toEqual(await historyIds(a.db))

    // The next workout's plan (targets, sets) is the same on both devices.
    const at = new Date('2026-12-03T09:00:00.000Z')
    await startSession(at, a.db)
    await startSession(at, b.db)
    const planA = (await getActiveSession(a.db))!.session.plan
    const planB = (await getActiveSession(b.db))!.session.plan
    expect(planB).toEqual(planA)
  })

  it('AC13: pulls more rows than one page, all with the same server time', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    const id = await playWorkout(a.db, '2026-12-01T09:00:00.000Z')
    const count = PAGE_SIZE * 2 + 37
    await a.db.sets.bulkAdd(
      Array.from({ length: count }, (_, i) => ({
        id: `extra-${String(i).padStart(4, '0')}`, sessionId: id, slotPosition: 1, exerciseSlug: 'knee-push-up',
        setNumber: i + 2, target: 8, result: 8, rating: null, createdAt: '2026-12-01T09:10:00.000Z',
      })),
    )
    await a.engine.syncAfterSignIn(USER)
    expect(server.rows(USER, 'sets')).toHaveLength(count + 1)

    const b = device(server)
    await b.engine.syncAfterSignIn(USER)
    expect(await b.db.sets.count()).toBe(count + 1)
  })

  it('AC14: both empty: nothing to apply, and later writes upload', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)
    expect(await getSavedProgram(b.db)).toBeNull()
    await onboard(b.db, P1, '2026-12-03T08:00:00.000Z')
    await b.engine.sync()
    expect(server.rows(USER, 'userPrograms')).toHaveLength(1)
  })

  it("AC15: both have data: the account's program and levels win, both devices' workouts are kept", async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    const workoutA = await playWorkout(a.db, '2026-12-01T09:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const savedA = await getSavedProgram(a.db)

    const b = device(server)
    await onboard(b.db, P2, '2026-12-02T08:00:00.000Z')
    const workoutB = await playWorkout(b.db, '2026-12-02T09:00:00.000Z')
    await b.engine.syncAfterSignIn(USER)
    await a.engine.sync()

    for (const d of [a, b]) {
      const saved = await getSavedProgram(d.db)
      expect(saved?.program.slug).toBe('beginner_3x')
      expect(saved?.chainLevels.toSorted((x, y) => x.chain.localeCompare(y.chain))).toEqual(
        savedA?.chainLevels.toSorted((x, y) => x.chain.localeCompare(y.chain)),
      )
      expect(saved?.nextDayCode).toBe('B')
      // The current placement is the account's program's test, not B's newer one.
      expect(saved?.placementResult).toEqual(P1)
      expect((await historyIds(d.db)).toSorted()).toEqual([workoutA, workoutB].toSorted())
      expect(await d.db.userPrograms.count()).toBe(1)
    }
    expect(server.rows(USER, 'userPrograms')).toEqual([
      expect.objectContaining({ row: expect.objectContaining({ programSlug: 'beginner_3x' }) }),
    ])
  })

  it("AC25: another account's local data is cleared before the merge", async () => {
    const server = new FakeServer()
    server.createUser('user-b')
    server.createUser(USER)
    const asB = device(server, 'user-b')
    await onboard(asB.db, P2, '2026-12-02T08:00:00.000Z')
    await asB.engine.syncAfterSignIn('user-b')
    // Same device, now signed in as user A (no sign-out in between).
    const asA = createSyncEngine({ remote: async () => server.remote(USER), db: asB.db, untracked: asB.untracked })
    await asA.syncAfterSignIn(USER)
    expect(await getSavedProgram(asB.db)).toBeNull()
    expect(server.rows(USER, 'placementResults')).toEqual([])
    expect((await getSyncState(asB.untracked)).userId).toBe(USER)
  })
})

describe('ongoing sync (AC16-AC19)', () => {
  it("AC16: a workout on one device shows on the other after its sync, and 'changed' fires only when data changed", async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    const events: string[] = []
    const stop = onSyncEvent((e) => events.push(e))
    const id = await playWorkout(a.db, '2026-12-03T09:00:00.000Z')
    await a.engine.sync()
    expect(events).toEqual([]) // A's own rows coming back change nothing on A
    await b.engine.sync()
    expect(events).toEqual(['changed'])
    expect(await historyIds(b.db)).toEqual([id])
    expect((await getSavedProgram(b.db))?.nextDayCode).toBe('B')

    // The overlap re-reads the same rows: nothing changes.
    await b.engine.sync()
    expect(events).toEqual(['changed'])
    stop()
  })

  it('AC17: offline keeps the outbox and shows offline; the next sync uploads', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    server.offline = true
    await playWorkout(a.db, '2026-12-03T09:00:00.000Z')
    await a.engine.sync()
    expect(getSyncStatus().state).toBe('offline')
    expect(getSyncStatus().pending).toBeGreaterThan(0)
    expect(server.rows(USER, 'workoutSessions')).toEqual([])

    server.offline = false
    await a.engine.sync()
    expect(getSyncStatus()).toEqual({ state: 'idle', pending: 0 })
    expect(server.rows(USER, 'workoutSessions')).toHaveLength(1)
  })

  it('AC18: the later change wins; both workouts are kept', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    // Both offline: A changes push at 09:00 (and logs a workout), B at 10:00.
    vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
    const workoutA = await playWorkout(a.db, '2026-12-03T09:00:00.000Z')
    await a.db.userChainLevels.put({ chain: 'push', level: 4, updatedAt: '2026-12-03T09:00:00.000Z' })
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
    const workoutB = await playWorkout(b.db, '2026-12-03T10:00:00.000Z')
    await b.db.userChainLevels.put({ chain: 'push', level: 2, updatedAt: '2026-12-03T10:00:00.000Z' })

    await a.engine.sync()
    await b.engine.sync()
    await a.engine.sync()
    for (const d of [a, b]) {
      expect((await d.db.userChainLevels.get('push'))?.level).toBe(2)
      expect((await historyIds(d.db)).toSorted()).toEqual([workoutA, workoutB].toSorted())
    }
  })

  it('AC19: with two workouts in progress, the earlier one is ended with its progression', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    const early = await startSession(new Date('2026-12-03T09:00:00.000Z'), a.db)
    const first = (await getActiveSession(a.db))!.session.plan[0]!
    await logSet({ sessionId: early, position: first.position, setNumber: 1, result: first.target }, new Date('2026-12-03T09:05:00.000Z'), a.db)
    const late = await startSession(new Date('2026-12-03T10:00:00.000Z'), b.db)
    await a.engine.sync()
    await b.engine.sync()

    expect((await getActiveSession(b.db))?.session.id).toBe(late)
    expect((await b.db.workoutSessions.get(early))?.status).toBe('ended')
    await b.engine.sync()
    await a.engine.sync()
    expect((await getActiveSession(a.db))?.session.id).toBe(late)
    expect(await historyIds(a.db)).toEqual([early])
  })
})

describe('failures, sign-out and a deleted account (AC22, AC24, AC25, AC27)', () => {
  it('AC27: a failed download leaves guest data, the program and the outbox untouched', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    await onboard(b.db, P2, '2026-12-02T08:00:00.000Z')
    const before = { program: await getSavedProgram(b.db), pending: await countPendingChanges(b.untracked) }
    server.failPull = true
    await expect(b.engine.syncAfterSignIn(USER)).rejects.toBeInstanceOf(DownloadFailedError)
    expect(await getSavedProgram(b.db)).toEqual(before.program)
    expect(await countPendingChanges(b.untracked)).toBe(before.pending)
    expect((await getSyncState(b.untracked)).userId).toBeNull()
  })

  it('a failed upload after a good download leaves the user signed in with the merged data', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const b = device(server)
    await onboard(b.db, P1, '2026-12-02T08:00:00.000Z')
    server.failPush = true
    await b.engine.syncAfterSignIn(USER)
    expect((await getSyncState(b.untracked)).userId).toBe(USER)
    expect(getSyncStatus().state).toBe('failed')
    expect(await countPendingChanges(b.untracked)).toBeGreaterThan(0)
  })

  it('AC24: a deleted account clears this device and fires signed-out', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    await a.db.settings.put({ key: 'sound', value: false })
    const events: string[] = []
    const stop = onSyncEvent((e) => events.push(e))
    server.deleteUser(USER)
    await a.engine.sync()
    expect(events).toEqual(['signed-out'])
    expect(await getSavedProgram(a.db)).toBeNull()
    expect((await getSyncState(a.untracked)).userId).toBeNull()
    expect(await a.db.settings.get('sound')).toEqual({ key: 'sound', value: false })
    stop()
  })

  it('AC24: deleteAccount deletes on the server and clears the device', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    await a.engine.deleteAccount()
    expect(server.exists(USER)).toBe(false)
    expect(await getSavedProgram(a.db)).toBeNull()
  })

  it('AC22, AC25: a sign-out during a pull leaves nothing behind', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)
    await playWorkout(a.db, '2026-12-03T09:00:00.000Z')
    await a.engine.sync()

    let release = () => {}
    server.pullGate = new Promise<void>((resolve) => (release = resolve))
    const syncing = b.engine.sync()
    const signingOut = b.engine.signOutAndClear()
    release()
    await Promise.all([syncing, signingOut])
    expect(await b.db.workoutSessions.count()).toBe(0)
    expect(await b.db.userPrograms.count()).toBe(0)
    expect((await getSyncState(b.untracked)).userId).toBeNull()
  })

  it('a failed sign-out does not leave later syncs stopped', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const failing = createSyncEngine({
      remote: async () => ({ ...server.remote(USER), signOutLocally: async () => { throw new Error('storage') } }),
      db: a.db,
      untracked: a.untracked,
    })
    await expect(failing.signOutAndClear()).rejects.toThrow('storage')
    // Linked again (as after a new sign-in), sync runs instead of staying stopped.
    await a.untracked.syncState.put({ key: 'state', userId: USER, cursors: {} })
    await onboard(a.db, P1, '2026-12-02T08:00:00.000Z') // the clear removed the program
    await playWorkout(a.db, '2026-12-03T09:00:00.000Z')
    await failing.sync()
    expect(server.rows(USER, 'workoutSessions')).toHaveLength(1)
  })

  it('sync never throws when clearing a gone account fails; the status shows the failure', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await a.engine.syncAfterSignIn(USER)
    server.deleteUser(USER)
    const broken = createSyncEngine({
      remote: async () => ({ ...server.remote(USER), signOutLocally: async () => { throw new Error('storage') } }),
      db: a.db,
      untracked: a.untracked,
    })
    await expect(broken.sync()).resolves.toBeUndefined()
    expect(getSyncStatus().state).toBe('failed')
  })
})

describe('exercise types selection sync (exercise types spec AC29)', () => {
  const NONE: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }
  const WITHOUT_PUSH = ALL_TYPES.filter((t) => t !== 'push')

  it('a selection change shows on the other device, and a later workout there does not undo it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P2, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    // A drops Push at 09:00; B, not yet synced, ends a workout at 10:00 (a later program write).
    vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
    await saveExerciseTypes({ equipment: [], types: WITHOUT_PUSH, tests: [], results: NONE, now: new Date() }, a.db)
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
    await playWorkout(b.db, '2026-12-03T10:00:00.000Z')

    await a.engine.sync()
    await b.engine.sync()
    await a.engine.sync()
    for (const d of [a, b]) {
      expect(await getExerciseTypes(d.db)).toEqual(WITHOUT_PUSH)
      expect((await getSavedProgram(d.db))?.nextDayCode).toBe('B')
    }
    // B's next workout follows the synced selection.
    await startSession(new Date('2026-12-04T09:00:00.000Z'), b.db)
    expect((await getActiveSession(b.db))?.session.plan.some((e) => e.chain === 'push')).toBe(false)
  })

  it("the later of two devices' selection changes wins", async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P2, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
    await saveExerciseTypes({ equipment: [], types: WITHOUT_PUSH, tests: [], results: NONE, now: new Date() }, a.db)
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
    await saveExerciseTypes({ equipment: [], types: ['squat', 'plank'], tests: [], results: NONE, now: new Date() }, b.db)

    await b.engine.sync()
    await a.engine.sync()
    await b.engine.sync()
    for (const d of [a, b]) expect(await getExerciseTypes(d.db)).toEqual(['squat', 'plank'])
  })

  it("first sign-in onto an account without a program uploads the device's selection", async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await saveOnboarding(
      { results: NONE, assignment: assignProgram(NONE, catalog, ['pull']), now: new Date('2026-12-02T08:00:00.000Z'), types: ['pull'] },
      a.db,
    )
    await a.engine.syncAfterSignIn(USER)
    expect(server.rows(USER, 'userExerciseTypes')).toEqual([
      expect.objectContaining({ row: { types: ['pull'], equipment: [], equipmentChangedAt: null, picks: [] } }),
    ])
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)
    expect(await getExerciseTypes(b.db)).toEqual(['pull'])
  })

  it("first sign-in with both sides holding a program: the account's selection wins, a guest's is dropped", async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    await saveOnboarding(
      { results: { pushUpsMax: null, squats60s: null, plankSec: null }, assignment: assignProgram(NONE, catalog, ['pull']), now: new Date('2026-12-02T08:00:00.000Z'), types: ['pull'] },
      b.db,
    )
    await b.engine.syncAfterSignIn(USER)
    expect(await getExerciseTypes(b.db)).toEqual(ALL_TYPES)
    expect(server.rows(USER, 'userExerciseTypes')).toEqual([])
  })
})

describe('language sync (Hebrew language support spec AC22, AC23, AC25, AC26)', () => {
  const language = async (d: { db: PlainFitDb }) => {
    // The app adopts a pulled choice after the sync; with no workout active it applies.
    await adoptAccountLanguage(d.db)
    return getDeviceLanguage(d.db)
  }

  it('AC22: A picks Hebrew at 10:00, B picks English at 10:05: both devices end in English', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
    await saveLanguage('he', a.db)
    vi.setSystemTime(new Date('2026-12-03T10:05:00.000Z'))
    await saveLanguage('en', b.db)

    await a.engine.sync()
    await b.engine.sync()
    await a.engine.sync()
    expect(await language(a)).toBe('en')
    expect(await language(b)).toBe('en')
    expect(server.rows(USER, 'userLanguage')).toEqual([expect.objectContaining({ row: { language: 'en' } })])
  })

  it('a change on one device shows on the other after its next sync', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    const b = device(server)
    await b.engine.syncAfterSignIn(USER)

    await saveLanguage('he', a.db)
    await a.engine.sync()
    await b.engine.sync()
    expect(await language(b)).toBe('he')
  })

  it('AC23: first sign-in, only the account has a choice: the device takes it', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await saveLanguage('he', a.db)
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    await b.engine.syncAfterSignIn(USER)
    expect(await language(b)).toBe('he')
  })

  it('AC23: first sign-in tells the open screen that account data arrived, so its language shows without a tap', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await saveLanguage('he', a.db)
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    const events: string[] = []
    const stop = onSyncEvent((event) => events.push(event))
    await b.engine.syncAfterSignIn(USER)
    stop()
    expect(events).toContain('changed')
  })

  it('AC23: first sign-in, only the device has a choice: it uploads, even onto an account with a program', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    await onboard(b.db, P2, '2026-12-02T08:00:00.000Z')
    await saveLanguage('he', b.db)
    await b.engine.syncAfterSignIn(USER)
    expect(server.rows(USER, 'userLanguage')).toEqual([expect.objectContaining({ row: { language: 'he' } })])
    expect(await language(b)).toBe('he')
  })

  it('AC23: first sign-in, both have a choice: the later one wins on both', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
    await saveLanguage('en', a.db)
    await a.engine.syncAfterSignIn(USER)

    const b = device(server)
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
    await saveLanguage('he', b.db)
    await b.engine.syncAfterSignIn(USER)
    await a.engine.sync()
    expect(await language(a)).toBe('he')
    expect(await language(b)).toBe('he')

    // And an older device choice loses to a later account one.
    const c = device(server)
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    await saveLanguage('en', c.db)
    vi.setSystemTime(new Date('2026-12-03T11:00:00.000Z'))
    await c.engine.syncAfterSignIn(USER)
    expect(await language(c)).toBe('he')
  })

  it('AC23: first sign-in, neither has a choice: nothing is stored', async () => {
    const server = new FakeServer()
    server.createUser(USER)
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await a.engine.syncAfterSignIn(USER)
    expect(server.rows(USER, 'userLanguage')).toEqual([])
    expect(await language(a)).toBeNull()
  })

  it("AC25, AC26: after A signs out, the device keeps A's language; B with no choice keeps it and uploads nothing", async () => {
    const server = new FakeServer()
    server.createUser(USER)
    server.createUser('user-b')
    const a = device(server)
    await onboard(a.db, P1, '2026-12-01T08:00:00.000Z')
    await saveLanguage('he', a.db)
    await a.engine.syncAfterSignIn(USER)
    await a.engine.signOutAndClear()
    expect(await a.db.userLanguage.count()).toBe(0)
    expect(await getDeviceLanguage(a.db)).toBe('he')

    const asB = createSyncEngine({ remote: async () => server.remote('user-b'), db: a.db, untracked: a.untracked })
    await asB.syncAfterSignIn('user-b')
    expect(await language(a)).toBe('he')
    expect(server.rows('user-b', 'userLanguage')).toEqual([])
  })

  it("AC26: B's own choice applies after A signed out on the same device", async () => {
    const server = new FakeServer()
    server.createUser(USER)
    server.createUser('user-b')
    const other = device(server, 'user-b')
    await saveLanguage('en', other.db)
    await other.engine.syncAfterSignIn('user-b')

    const a = device(server)
    await saveLanguage('he', a.db)
    await a.engine.syncAfterSignIn(USER)
    await a.engine.signOutAndClear()
    const asB = createSyncEngine({ remote: async () => server.remote('user-b'), db: a.db, untracked: a.untracked })
    await asB.syncAfterSignIn('user-b')
    expect(await language(a)).toBe('en')
    expect(server.rows(USER, 'userLanguage')).toEqual([expect.objectContaining({ row: { language: 'he' } })])
  })
})
