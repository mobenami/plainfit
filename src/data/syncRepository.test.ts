import { Dexie } from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlainFitDb, type SetRow, type UserChainLevelRow } from './db'
import {
  applyRemote,
  clearAccountData,
  countPendingChanges,
  getActiveSessions,
  getPendingChanges,
  getSyncState,
  hasLocalData,
  LANGUAGE_KEY,
  markPushed,
  PROGRAM_KEY,
  SELECTION_KEY,
  type SyncRecord,
} from './syncRepository'

const opened: Dexie[] = []

afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close()
    await Dexie.delete(d.name)
  }
})

/** The app's tracked connection and sync's untracked one, on one database. */
function pair() {
  const name = `test-${crypto.randomUUID()}`
  const tracked = new PlainFitDb(name)
  const untracked = new PlainFitDb(name, { tracked: false })
  opened.push(tracked, untracked)
  return { tracked, untracked }
}

const USER = 'user-a'
const level = (chain: string, value: number): UserChainLevelRow => ({ chain, level: value, updatedAt: '2026-12-01T08:00:00.000Z' })
const levelRecord = (chain: string, value: number | null, modifiedAt: string): SyncRecord => ({
  table: 'userChainLevels',
  key: chain,
  modifiedAt,
  row: value === null ? null : level(chain, value),
})
const programRecord = (nextDayCode: string, modifiedAt: string): SyncRecord => ({
  table: 'userPrograms',
  key: PROGRAM_KEY,
  modifiedAt,
  row: { programSlug: 'beginner_3x', startedAt: '2026-12-01T08:00:00.000Z', nextDayCode },
})
const link = (untracked: PlainFitDb, records: SyncRecord[], extra: Partial<Parameters<typeof applyRemote>[0]> = {}) =>
  applyRemote({ expectUserId: null, userId: USER, records, cursors: {}, ...extra }, untracked)

describe('getPendingChanges and markPushed', () => {
  it('pairs each outbox entry with the current row, or null for a delete', async () => {
    const { tracked, untracked } = pair()
    await tracked.userChainLevels.put(level('push', 3))
    await tracked.userChainLevels.put(level('squat', 2))
    await tracked.userChainLevels.delete('squat')
    const { records } = await getPendingChanges(untracked)
    expect(records.map((r) => [r.key, r.row])).toEqual([
      ['push', level('push', 3)],
      ['squat', null],
    ])
  })

  it('collapses the program into one record without its local id, and never sends a removed program', async () => {
    const { tracked, untracked } = pair()
    await tracked.userPrograms.add({ id: 'old', programSlug: 'beginner_3x', startedAt: 's', nextDayCode: 'A' })
    await tracked.userPrograms.clear()
    await tracked.userPrograms.add({ id: 'new', programSlug: 'beginner_3x', startedAt: 's', nextDayCode: 'B' })
    let { records } = await getPendingChanges(untracked)
    expect(records).toEqual([
      expect.objectContaining({ table: 'userPrograms', key: PROGRAM_KEY, row: { programSlug: 'beginner_3x', startedAt: 's', nextDayCode: 'B' } }),
    ])
    await tracked.userPrograms.clear()
    ;({ records } = await getPendingChanges(untracked))
    expect(records).toEqual([])
  })

  it('markPushed keeps a change made in the same millisecond as the one it pushed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
    const { tracked, untracked } = pair()
    await tracked.userChainLevels.put(level('push', 3))
    const { entries } = await getPendingChanges(untracked)
    await tracked.userChainLevels.put(level('push', 4)) // same Date.now()
    await markPushed(entries, untracked)
    expect(await countPendingChanges(untracked)).toBe(1)
    vi.useRealTimers()
  })

  it('markPushed keeps an entry that changed again during the push', async () => {
    const { tracked, untracked } = pair()
    await tracked.userChainLevels.put(level('push', 3))
    await tracked.userChainLevels.put(level('squat', 2))
    const { entries } = await getPendingChanges(untracked)
    await new Promise((r) => setTimeout(r, 2))
    await tracked.userChainLevels.put(level('squat', 3))
    await markPushed(entries, untracked)
    expect((await untracked.syncOutbox.toArray()).map((e) => e.key)).toEqual(['squat'])
    expect(await countPendingChanges(untracked)).toBe(1)
  })
})

describe('applyRemote (AC13, AC15, AC18, AC25)', () => {
  it('inserts new rows, sets the user and the cursors, and survives a reopen', async () => {
    const { tracked, untracked } = pair()
    const result = await link(untracked, [levelRecord('push', 3, '2026-12-01T08:00:00.000Z')], {
      cursors: { userChainLevels: { at: '2026-12-01T08:00:00.123456+00:00', key: 'push' } },
    })
    expect(result).toEqual({ written: true, changed: true })
    tracked.close()
    await tracked.open()
    expect(await tracked.userChainLevels.get('push')).toEqual(level('push', 3))
    expect(await getSyncState(untracked)).toEqual({
      key: 'state',
      userId: USER,
      cursors: { userChainLevels: { at: '2026-12-01T08:00:00.123456+00:00', key: 'push' } },
    })
    // Applying isn't a local change: nothing to push.
    expect(await countPendingChanges(untracked)).toBe(0)
  })

  it.each([
    ['remote later than the pending change: applied, entry dropped', '2026-12-03T11:00:00.000Z', 2, 0],
    ['remote equal to the pending change: applied (tie goes to the remote)', '2026-12-03T10:00:00.000Z', 2, 0],
    ['pending change later: skipped, entry kept', '2026-12-03T09:00:00.000Z', 4, 1],
  ])('%s', async (_name, remoteAt, expectedLevel, expectedPending) => {
    const { untracked } = pair()
    await link(untracked, [])
    await untracked.userChainLevels.put(level('push', 4))
    await untracked.syncOutbox.put({ table: 'userChainLevels', key: 'push', modifiedAt: '2026-12-03T10:00:00.000Z', rev: 'r1' })
    await applyRemote({ expectUserId: USER, userId: USER, records: [levelRecord('push', 2, remoteAt)], cursors: {} }, untracked)
    expect((await untracked.userChainLevels.get('push'))?.level).toBe(expectedLevel)
    expect(await countPendingChanges(untracked)).toBe(expectedPending)
  })

  it('a tombstone deletes, and applying the same records twice changes nothing more', async () => {
    const { untracked } = pair()
    const set: SetRow = {
      id: 's1', sessionId: 'w1', slotPosition: 1, exerciseSlug: 'knee-push-up', setNumber: 1,
      target: 8, result: 8, rating: null, createdAt: '2026-12-01T09:00:00.000Z',
    }
    await link(untracked, [{ table: 'sets', key: 's1', modifiedAt: '2026-12-01T09:00:00.000Z', row: set }])
    const records: SyncRecord[] = [{ table: 'sets', key: 's1', modifiedAt: '2026-12-01T10:00:00.000Z', row: null }]
    await applyRemote({ expectUserId: USER, userId: USER, records, cursors: {} }, untracked)
    await applyRemote({ expectUserId: USER, userId: USER, records, cursors: {} }, untracked)
    expect(await untracked.sets.count()).toBe(0)
  })

  it('applies a pulled program onto the single local row, keeping its id, or adds one', async () => {
    const { untracked } = pair()
    await link(untracked, [programRecord('A', '2026-12-01T08:00:00.000Z')])
    const [added] = await untracked.userPrograms.toArray()
    expect(added).toMatchObject({ nextDayCode: 'A' })
    await applyRemote({ expectUserId: USER, userId: USER, records: [programRecord('B', '2026-12-02T08:00:00.000Z')], cursors: {} }, untracked)
    const rows = await untracked.userPrograms.toArray()
    expect(rows).toEqual([{ ...added, nextDayCode: 'B' }])
  })

  it('keeps a later local program change over a pulled one', async () => {
    const { tracked, untracked } = pair()
    await link(untracked, [programRecord('A', '2026-12-01T08:00:00.000Z')])
    const [row] = await tracked.userPrograms.toArray()
    await tracked.userPrograms.put({ ...row!, nextDayCode: 'B' }) // now, after Dec 1
    await applyRemote({ expectUserId: USER, userId: USER, records: [programRecord('A', '2026-12-02T08:00:00.000Z')], cursors: {} }, untracked)
    expect((await untracked.userPrograms.toArray())[0]?.nextDayCode).toBe('B')
  })

  it('dropLocalProgram replaces the program and levels and their pending changes, keeping workouts (AC15)', async () => {
    const { tracked, untracked } = pair()
    await tracked.userPrograms.add({ id: 'guest', programSlug: 'intermediate_3x', startedAt: 's', nextDayCode: 'B' })
    await tracked.userChainLevels.bulkPut([level('push', 4), level('shoulder', 1)])
    await tracked.placementResults.add({ id: 'p-guest', pushUpsMax: 10, squats60s: 35, plankSec: 60, takenAt: 't' })
    await link(untracked, [programRecord('A', '2026-12-01T08:00:00.000Z'), levelRecord('push', 3, '2026-12-01T08:00:00.000Z')], {
      dropLocalProgram: true,
    })
    expect(await untracked.userPrograms.toArray()).toEqual([expect.objectContaining({ programSlug: 'beginner_3x', nextDayCode: 'A' })])
    expect(await untracked.userChainLevels.toArray()).toEqual([level('push', 3)])
    const pending = await untracked.syncOutbox.toArray()
    expect(pending.map((e) => e.table)).toEqual(['placementResults'])
  })

  it('writes nothing once the device no longer belongs to the user (sign-out during a pull)', async () => {
    const { untracked } = pair()
    await link(untracked, [])
    await clearAccountData(untracked)
    const result = await applyRemote(
      { expectUserId: USER, userId: USER, records: [levelRecord('push', 3, '2026-12-01T08:00:00.000Z')], cursors: {} },
      untracked,
    )
    expect(result).toEqual({ written: false, changed: false })
    expect(await untracked.userChainLevels.count()).toBe(0)
    expect((await getSyncState(untracked)).userId).toBeNull()
  })
})

describe('clearAccountData and getActiveSessions', () => {
  it('clears every synced table, the outbox and the sync state, keeping the sound setting (AC22)', async () => {
    const { tracked, untracked } = pair()
    await tracked.settings.put({ key: 'sound', value: false })
    await tracked.userChainLevels.put(level('push', 3))
    await tracked.placementResults.add({ id: 'p', pushUpsMax: 1, squats60s: 1, plankSec: 1, takenAt: 't' })
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    await link(untracked, [])
    await clearAccountData(untracked)
    expect(await untracked.userExerciseTypes.count()).toBe(0)
    expect(await untracked.userChainLevels.count()).toBe(0)
    expect(await untracked.placementResults.count()).toBe(0)
    expect(await countPendingChanges(untracked)).toBe(0)
    expect((await getSyncState(untracked)).userId).toBeNull()
    expect(await untracked.settings.get('sound')).toEqual({ key: 'sound', value: false })
  })

  it('lists workouts in progress', async () => {
    const { untracked } = pair()
    const base = { programSlug: 'beginner_3x', dayCode: 'A', endedAt: null, plan: [], skipped: [], levelChanges: [] }
    await untracked.workoutSessions.bulkAdd([
      { ...base, id: 'a', status: 'active', startedAt: '2026-12-03T09:00:00.000Z' },
      { ...base, id: 'b', status: 'ended', startedAt: '2026-12-02T09:00:00.000Z', endedAt: '2026-12-02T10:00:00.000Z' },
    ])
    expect(await getActiveSessions(untracked)).toEqual([{ id: 'a', startedAt: '2026-12-03T09:00:00.000Z' }])
  })
})

describe('hasLocalData (email link spec AC15)', () => {
  const session = {
    id: 's',
    programSlug: 'beginner_3x',
    dayCode: 'A',
    status: 'ended',
    startedAt: '2026-12-02T09:00:00.000Z',
    endedAt: '2026-12-02T10:00:00.000Z',
    plan: [],
    skipped: [],
    levelChanges: [],
  } as const

  it('is false on an empty device, even with the sound setting and a selection', async () => {
    const { tracked, untracked } = pair()
    await tracked.settings.put({ key: 'sound', value: false })
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    expect(await hasLocalData(untracked)).toBe(false)
  })

  it.each([
    ['a program', (db: PlainFitDb) => db.userPrograms.add({ id: 'u', programSlug: 'beginner_3x', startedAt: 't', nextDayCode: 'A' })],
    ['only a placement test', (db: PlainFitDb) => db.placementResults.add({ id: 'p', pushUpsMax: 1, squats60s: 1, plankSec: 1, takenAt: 't' })],
    ['only a workout', (db: PlainFitDb) => db.workoutSessions.add({ ...session, plan: [], skipped: [], levelChanges: [] })],
  ])('is true with %s', async (_name, seed) => {
    const { tracked, untracked } = pair()
    await seed(tracked)
    expect(await hasLocalData(untracked)).toBe(true)
  })
})

describe('the exercise types selection (exercise types spec AC29)', () => {
  // Built from strings; the cast is safe because each test passes known type ids.
  const selectionRecord = (types: string[], modifiedAt: string): SyncRecord =>
    ({ table: 'userExerciseTypes', key: SELECTION_KEY, modifiedAt, row: { types, equipment: [], equipmentChangedAt: null, picks: [] } }) as SyncRecord

  it('pushes one selection record, and none without a row', async () => {
    const { tracked, untracked } = pair()
    expect((await getPendingChanges(untracked)).records).toEqual([])
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['push', 'pull'] })
    const { records } = await getPendingChanges(untracked)
    expect(records.filter((r) => r.table === 'userExerciseTypes')).toEqual([
      expect.objectContaining({ key: SELECTION_KEY, row: { types: ['push', 'pull'], equipment: [], equipmentChangedAt: null, picks: [] } }),
    ])
  })

  it('applies a pulled selection, and a later local change wins over an older pulled one', async () => {
    const { tracked, untracked } = pair()
    await link(untracked, [selectionRecord(['squat'], '2026-12-01T08:00:00.000Z')])
    expect(await untracked.userExerciseTypes.toArray()).toEqual([{ key: 'selection', types: ['squat'], equipment: [], equipmentChangedAt: null, picks: [] }])

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    vi.useRealTimers()
    await applyRemote(
      { expectUserId: USER, userId: USER, records: [selectionRecord(['plank'], '2026-12-02T08:00:00.000Z')], cursors: {} },
      untracked,
    )
    expect(await untracked.userExerciseTypes.toArray()).toEqual([{ key: 'selection', types: ['pull'] }])
  })

  it('a later pulled selection replaces an older pending one', async () => {
    const { tracked, untracked } = pair()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T08:00:00.000Z'))
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    vi.useRealTimers()
    await link(untracked, [selectionRecord(['plank'], '2026-12-02T08:00:00.000Z')])
    expect(await untracked.userExerciseTypes.toArray()).toEqual([{ key: 'selection', types: ['plank'], equipment: [], equipmentChangedAt: null, picks: [] }])
  })

  it('ignores a pulled selection tombstone', async () => {
    const { tracked, untracked } = pair()
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    await link(untracked, [{ table: 'userExerciseTypes', key: SELECTION_KEY, modifiedAt: '2027-01-01T08:00:00.000Z', row: null }])
    expect(await untracked.userExerciseTypes.toArray()).toEqual([{ key: 'selection', types: ['pull'] }])
  })

  it('dropLocalProgram drops the local selection and its pending change with the program', async () => {
    const { tracked, untracked } = pair()
    await tracked.userPrograms.add({ id: 'guest', programSlug: 'intermediate_3x', startedAt: 's', nextDayCode: 'B' })
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    await link(untracked, [programRecord('A', '2026-12-01T08:00:00.000Z')], { dropLocalProgram: true })
    expect(await untracked.userExerciseTypes.count()).toBe(0)
    expect((await untracked.syncOutbox.toArray()).some((e) => e.table === 'userExerciseTypes')).toBe(false)
  })

  // Pull-up bar spec AC17: the equipment travels with the selection, both ways.
  it('pushes the equipment and its change time with the selection', async () => {
    const { tracked, untracked } = pair()
    await tracked.userExerciseTypes.put({
      key: 'selection', types: ['pull'], equipment: ['pull_up_bar'], equipmentChangedAt: '2026-12-02T08:00:00.000Z',
    })
    const { records } = await getPendingChanges(untracked)
    expect(records.filter((r) => r.table === 'userExerciseTypes')).toEqual([
      expect.objectContaining({
        row: { types: ['pull'], equipment: ['pull_up_bar'], equipmentChangedAt: '2026-12-02T08:00:00.000Z', picks: [] },
      }),
    ])
  })

  it('treats a row saved before the bar as unchanged when the same selection is pulled with no equipment', async () => {
    const { untracked } = pair()
    await untracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    const { written, changed } = await link(untracked, [selectionRecord(['pull'], '2026-12-02T08:00:00.000Z')])
    expect(written).toBe(true)
    expect(changed).toBe(false)
    expect(await untracked.userExerciseTypes.get('selection')).toEqual({ key: 'selection', types: ['pull'] })
  })

  it('applies a pulled selection with the bar; a later pending local change still wins', async () => {
    const { tracked, untracked } = pair()
    const withBar = (modifiedAt: string): SyncRecord => ({
      table: 'userExerciseTypes', key: SELECTION_KEY, modifiedAt,
      row: { types: ['pull'], equipment: ['pull_up_bar'], equipmentChangedAt: modifiedAt, picks: [] },
    })
    await link(untracked, [withBar('2026-12-01T08:00:00.000Z')])
    expect(await untracked.userExerciseTypes.get('selection')).toEqual({
      key: 'selection', types: ['pull'], equipment: ['pull_up_bar'], equipmentChangedAt: '2026-12-01T08:00:00.000Z', picks: [],
    })

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'], equipment: [], equipmentChangedAt: '2026-12-03T08:00:00.000Z' })
    vi.useRealTimers()
    await applyRemote({ expectUserId: USER, userId: USER, records: [withBar('2026-12-02T08:00:00.000Z')], cursors: {} }, untracked)
    expect((await untracked.userExerciseTypes.get('selection'))?.equipment).toEqual([])
  })

  it('dropLocalProgram keeps the account\'s pulled selection', async () => {
    const { tracked, untracked } = pair()
    await tracked.userPrograms.add({ id: 'guest', programSlug: 'intermediate_3x', startedAt: 's', nextDayCode: 'B' })
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['pull'] })
    await link(untracked, [programRecord('A', '2026-12-01T08:00:00.000Z'), selectionRecord(['squat'], '2026-12-01T08:00:00.000Z')], {
      dropLocalProgram: true,
    })
    expect(await untracked.userExerciseTypes.toArray()).toEqual([{ key: 'selection', types: ['squat'], equipment: [], equipmentChangedAt: null, picks: [] }])
  })
})

// Choose individual exercises spec AC25: the picks travel with the selection.
describe('the picks on the selection', () => {
  const withPicks = (picks: string[], modifiedAt: string): SyncRecord => ({
    table: 'userExerciseTypes', key: SELECTION_KEY, modifiedAt,
    row: { types: ['push', 'pull'], equipment: [], equipmentChangedAt: null, picks },
  })

  it('pushes the picks with the selection', async () => {
    const { tracked, untracked } = pair()
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['push', 'pull'], picks: ['knee_push_up'] })
    const { records } = await getPendingChanges(untracked)
    expect(records.filter((r) => r.table === 'userExerciseTypes')).toEqual([
      expect.objectContaining({ row: { types: ['push', 'pull'], equipment: [], equipmentChangedAt: null, picks: ['knee_push_up'] } }),
    ])
  })

  it('applies a pulled selection whose types match but whose picks differ', async () => {
    const { untracked } = pair()
    await untracked.userExerciseTypes.put({ key: 'selection', types: ['push', 'pull'], equipment: [], equipmentChangedAt: null, picks: [] })
    const { written, changed } = await link(untracked, [withPicks(['diamond_push_up'], '2026-12-02T08:00:00.000Z')])
    expect(written).toBe(true)
    expect(changed).toBe(true)
    expect((await untracked.userExerciseTypes.get('selection'))?.picks).toEqual(['diamond_push_up'])
  })

  it('treats a row saved before picks as no picks when the same selection is pulled with none', async () => {
    const { untracked } = pair()
    await untracked.userExerciseTypes.put({ key: 'selection', types: ['push', 'pull'], equipment: [], equipmentChangedAt: null })
    const { written, changed } = await link(untracked, [withPicks([], '2026-12-02T08:00:00.000Z')])
    expect(written).toBe(true)
    expect(changed).toBe(false)
    expect(await untracked.userExerciseTypes.get('selection')).toEqual({
      key: 'selection', types: ['push', 'pull'], equipment: [], equipmentChangedAt: null,
    })
  })

  it('first sign-in: a later local selection keeps its picks over the account\'s older ones', async () => {
    const { tracked, untracked } = pair()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T08:00:00.000Z'))
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['push', 'pull'], picks: ['knee_push_up'] })
    vi.useRealTimers()
    await link(untracked, [withPicks(['diamond_push_up'], '2026-12-02T08:00:00.000Z')])
    expect((await untracked.userExerciseTypes.get('selection'))?.picks).toEqual(['knee_push_up'])
    const { records } = await getPendingChanges(untracked)
    expect(records.find((r) => r.table === 'userExerciseTypes')?.row).toMatchObject({ picks: ['knee_push_up'] })
  })

  it("first sign-in: the account's later selection replaces the local picks", async () => {
    const { tracked, untracked } = pair()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T08:00:00.000Z'))
    await tracked.userExerciseTypes.put({ key: 'selection', types: ['push', 'pull'], picks: ['knee_push_up'] })
    vi.useRealTimers()
    await link(untracked, [withPicks(['diamond_push_up'], '2026-12-02T08:00:00.000Z')])
    expect((await untracked.userExerciseTypes.get('selection'))?.picks).toEqual(['diamond_push_up'])
  })
})

describe('the language choice (Hebrew language support spec AC22, AC23, AC25)', () => {
  const languageRecord = (language: 'en' | 'he', modifiedAt: string): SyncRecord => ({
    table: 'userLanguage',
    key: LANGUAGE_KEY,
    modifiedAt,
    row: { language },
  })
  const at = async (time: string, write: () => Promise<unknown>) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(time))
    await write()
    vi.useRealTimers()
  }

  it('pushes one language record, and none without a row', async () => {
    const { tracked, untracked } = pair()
    expect((await getPendingChanges(untracked)).records).toEqual([])
    await tracked.userLanguage.put({ key: 'language', language: 'en' })
    await tracked.userLanguage.put({ key: 'language', language: 'he' })
    const { records } = await getPendingChanges(untracked)
    expect(records.filter((r) => r.table === 'userLanguage')).toEqual([
      expect.objectContaining({ key: LANGUAGE_KEY, row: { language: 'he' } }),
    ])
  })

  it('applies a pulled choice (and only the choice: the device setting stays for adoption)', async () => {
    const { untracked } = pair()
    await untracked.settings.put({ key: 'language', value: 'en' })
    const { changed } = await link(untracked, [languageRecord('he', '2026-12-01T08:00:00.000Z')])
    expect(changed).toBe(true)
    expect(await untracked.userLanguage.toArray()).toEqual([{ key: 'language', language: 'he' }])
    expect(await untracked.settings.get('language')).toEqual({ key: 'language', value: 'en' })
  })

  it('keeps a later local choice over an older pulled one, and its outbox entry (AC22)', async () => {
    const { tracked, untracked } = pair()
    await at('2026-12-03T10:05:00.000Z', () => tracked.userLanguage.put({ key: 'language', language: 'en' }))
    await link(untracked, [languageRecord('he', '2026-12-03T10:00:00.000Z')])
    expect(await untracked.userLanguage.toArray()).toEqual([{ key: 'language', language: 'en' }])
    expect((await untracked.syncOutbox.toArray()).map((e) => e.table)).toEqual(['userLanguage'])
  })

  it('a later pulled choice replaces an older pending one; a tie goes to the remote', async () => {
    const later = pair()
    await at('2026-12-03T10:00:00.000Z', () => later.tracked.userLanguage.put({ key: 'language', language: 'he' }))
    await link(later.untracked, [languageRecord('en', '2026-12-03T10:05:00.000Z')])
    expect(await later.untracked.userLanguage.toArray()).toEqual([{ key: 'language', language: 'en' }])
    expect(await later.untracked.syncOutbox.count()).toBe(0)

    const tie = pair()
    await at('2026-12-03T10:00:00.000Z', () => tie.tracked.userLanguage.put({ key: 'language', language: 'he' }))
    await link(tie.untracked, [languageRecord('en', '2026-12-03T10:00:00.000Z')])
    expect(await tie.untracked.userLanguage.toArray()).toEqual([{ key: 'language', language: 'en' }])
  })

  it('ignores a pulled tombstone', async () => {
    const { tracked, untracked } = pair()
    await tracked.userLanguage.put({ key: 'language', language: 'he' })
    await link(untracked, [{ table: 'userLanguage', key: LANGUAGE_KEY, modifiedAt: '2027-01-01T08:00:00.000Z', row: null }])
    expect(await untracked.userLanguage.toArray()).toEqual([{ key: 'language', language: 'he' }])
  })

  it('dropLocalProgram keeps the guest\'s choice and its pending change: the later choice wins (AC23)', async () => {
    const { tracked, untracked } = pair()
    await tracked.userPrograms.add({ id: 'guest', programSlug: 'intermediate_3x', startedAt: 's', nextDayCode: 'B' })
    await tracked.userLanguage.put({ key: 'language', language: 'he' })
    await link(untracked, [programRecord('A', '2026-12-01T08:00:00.000Z')], { dropLocalProgram: true })
    expect(await untracked.userLanguage.toArray()).toEqual([{ key: 'language', language: 'he' }])
    expect((await untracked.syncOutbox.toArray()).some((e) => e.table === 'userLanguage')).toBe(true)
  })

  it('clearAccountData clears the choice and keeps the device language (AC25)', async () => {
    const { tracked, untracked } = pair()
    await tracked.settings.put({ key: 'language', value: 'he' })
    await tracked.userLanguage.put({ key: 'language', language: 'he' })
    await clearAccountData(untracked)
    expect(await untracked.userLanguage.count()).toBe(0)
    expect(await untracked.syncOutbox.count()).toBe(0)
    expect(await untracked.settings.get('language')).toEqual({ key: 'language', value: 'he' })
  })
})

// Choose individual exercises spec AC8: exercise tests sync like placement results.
describe('exercise test results', () => {
  const row = { id: 'e1', exerciseSlug: 'knee_push_up', result: 20, takenAt: '2026-12-02T08:00:00.000Z' }

  it('pushes a new exercise test, and counts as local data', async () => {
    const { tracked, untracked } = pair()
    expect(await hasLocalData(untracked)).toBe(false)
    await tracked.exerciseTestResults.add(row)
    const { records } = await getPendingChanges(untracked)
    expect(records.filter((r) => r.table === 'exerciseTestResults')).toEqual([
      expect.objectContaining({ table: 'exerciseTestResults', key: 'e1', row }),
    ])
    expect(await hasLocalData(untracked)).toBe(true)
  })

  it('applies a pulled exercise test and its delete, and clears with the account data', async () => {
    const { untracked } = pair()
    const record: SyncRecord = { table: 'exerciseTestResults', key: 'e1', modifiedAt: '2026-12-02T08:00:00.000Z', row }
    await link(untracked, [record])
    expect(await untracked.exerciseTestResults.get('e1')).toEqual(row)
    await clearAccountData(untracked)
    expect(await untracked.exerciseTestResults.count()).toBe(0)
    await link(untracked, [record])
    await applyRemote(
      { expectUserId: USER, userId: USER, records: [{ ...record, modifiedAt: '2026-12-03T08:00:00.000Z', row: null }], cursors: {} },
      untracked,
    )
    expect(await untracked.exerciseTestResults.count()).toBe(0)
  })
})
