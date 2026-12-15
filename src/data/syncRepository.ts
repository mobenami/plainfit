// Local side of sync (auth plan). Everything here uses the untracked
// connection: applying pulled rows or clearing the device must not be queued
// for upload again. Only src/sync calls these.

import {
  LANGUAGE_ROW_KEY,
  SELECTION_ROW_KEY,
  untrackedDb,
  type ExerciseTestResultRow,
  type OutboxEntry,
  type PlacementResultRow,
  type PlainFitDb,
  type SetRow,
  type SyncCursor,
  type SyncedTable,
  type SyncStateRow,
  type UserChainLevelRow,
  type UserExerciseTypesRow,
  type UserLanguageRow,
  type UserProgramRow,
  type WorkoutSessionRow,
} from './db'
import { SYNCED_TABLES } from './syncTracking'
import { localWins } from '../domain/sync'
import { normalizeEquipment } from '../domain/equipment'
import type { Equipment } from './catalog/types'

/** The data of a record as sync carries it. The program has no local id. */
export interface SyncRowByTable {
  placementResults: PlacementResultRow
  userPrograms: Omit<UserProgramRow, 'id'>
  userChainLevels: UserChainLevelRow
  workoutSessions: WorkoutSessionRow
  sets: SetRow
  /** The selection with its equipment, always both (pull-up bar spec AC17). */
  userExerciseTypes: Pick<UserExerciseTypesRow, 'types'> & {
    equipment: Equipment[]
    equipmentChangedAt: string | null
    /** The picked exercises, always sent (choose individual exercises spec AC25). */
    picks: string[]
  }
  userLanguage: Pick<UserLanguageRow, 'language'>
  exerciseTestResults: ExerciseTestResultRow
}

/**
 * One record to push or one pulled. `row` null is a delete (tombstone). The
 * program's key is always PROGRAM_KEY, the selection's SELECTION_KEY and the
 * language's LANGUAGE_KEY: there is one of each per user.
 */
export type SyncRecord = {
  [T in SyncedTable]: { table: T; key: string; modifiedAt: string; row: SyncRowByTable[T] | null }
}[SyncedTable]

export const PROGRAM_KEY = 'program'
export const SELECTION_KEY = SELECTION_ROW_KEY
export const LANGUAGE_KEY = LANGUAGE_ROW_KEY

function withoutId(program: UserProgramRow): SyncRowByTable['userPrograms'] {
  const row: SyncRowByTable['userPrograms'] = {
    programSlug: program.programSlug,
    startedAt: program.startedAt,
    nextDayCode: program.nextDayCode,
  }
  if (program.retestDismissedAt !== undefined) row.retestDismissedAt = program.retestDismissedAt
  return row
}

const EMPTY_STATE: SyncStateRow = { key: 'state', userId: null, cursors: {} }

const syncTables = (d: PlainFitDb) => [
  d.placementResults,
  d.userPrograms,
  d.userChainLevels,
  d.workoutSessions,
  d.sets,
  d.userExerciseTypes,
  // Every synced table must be here: clearAccountData and applyRemote open
  // their transactions over this list (Hebrew language support plan).
  d.userLanguage,
  d.exerciseTestResults,
]

export async function getSyncState(database: PlainFitDb = untrackedDb): Promise<SyncStateRow> {
  return (await database.syncState.get('state')) ?? EMPTY_STATE
}

export async function countPendingChanges(database: PlainFitDb = untrackedDb): Promise<number> {
  return database.syncOutbox.count()
}

/**
 * The outbox with each record's current local value, read in one snapshot.
 * The program's entries collapse into one record of the single local row; a
 * removed program is never sent (only an untracked sign-out removes it). The
 * selection and the language work the same way (exercise types plan,
 * decision 1; Hebrew language support plan).
 */
export async function getPendingChanges(
  database: PlainFitDb = untrackedDb,
): Promise<{ entries: OutboxEntry[]; records: SyncRecord[] }> {
  return database.transaction('r', [database.syncOutbox, ...syncTables(database)], async () => {
    const entries = await database.syncOutbox.toArray()
    const records: SyncRecord[] = []
    let programAt: string | null = null
    let selectionAt: string | null = null
    let languageAt: string | null = null
    for (const entry of entries) {
      const { key, modifiedAt } = entry
      switch (entry.table) {
        case 'userPrograms':
          if (programAt === null || localWins(modifiedAt, programAt)) programAt = modifiedAt
          break
        case 'userExerciseTypes':
          if (selectionAt === null || localWins(modifiedAt, selectionAt)) selectionAt = modifiedAt
          break
        case 'userLanguage':
          if (languageAt === null || localWins(modifiedAt, languageAt)) languageAt = modifiedAt
          break
        case 'placementResults':
          records.push({ table: entry.table, key, modifiedAt, row: (await database.placementResults.get(key)) ?? null })
          break
        case 'userChainLevels':
          records.push({ table: entry.table, key, modifiedAt, row: (await database.userChainLevels.get(key)) ?? null })
          break
        case 'workoutSessions':
          records.push({ table: entry.table, key, modifiedAt, row: (await database.workoutSessions.get(key)) ?? null })
          break
        case 'sets':
          records.push({ table: entry.table, key, modifiedAt, row: (await database.sets.get(key)) ?? null })
          break
        case 'exerciseTestResults':
          records.push({ table: entry.table, key, modifiedAt, row: (await database.exerciseTestResults.get(key)) ?? null })
          break
      }
    }
    const program = await database.userPrograms.toCollection().first()
    if (programAt !== null && program) {
      records.push({ table: 'userPrograms', key: PROGRAM_KEY, modifiedAt: programAt, row: withoutId(program) })
    }
    const selection = await database.userExerciseTypes.get(SELECTION_ROW_KEY)
    if (selectionAt !== null && selection) {
      records.push({
        table: 'userExerciseTypes',
        key: SELECTION_KEY,
        modifiedAt: selectionAt,
        row: {
          types: selection.types,
          equipment: normalizeEquipment(selection.equipment ?? []),
          equipmentChangedAt: selection.equipmentChangedAt ?? null,
          picks: selection.picks ?? [],
        },
      })
    }
    const language = await database.userLanguage.get(LANGUAGE_ROW_KEY)
    if (languageAt !== null && language) {
      records.push({
        table: 'userLanguage',
        key: LANGUAGE_KEY,
        modifiedAt: languageAt,
        row: { language: language.language },
      })
    }
    return { entries, records }
  })
}

/** Drops the pushed entries, except any that changed again during the push (a new `rev`). */
export async function markPushed(entries: OutboxEntry[], database: PlainFitDb = untrackedDb): Promise<void> {
  await database.transaction('rw', [database.syncOutbox], async () => {
    for (const entry of entries) {
      const current = await database.syncOutbox.get([entry.table, entry.key])
      if (current?.rev === entry.rev) {
        await database.syncOutbox.delete([entry.table, entry.key])
      }
    }
  })
}

async function dropOutbox(database: PlainFitDb, tables: SyncedTable[]) {
  const keys = (await database.syncOutbox.toArray())
    .filter((e) => tables.includes(e.table))
    .map((e): [SyncedTable, string] => [e.table, e.key])
  await database.syncOutbox.bulkDelete(keys)
}

/** JSON with sorted keys, so two rows compare by value whatever their key order. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).toSorted(([a], [b]) => a.localeCompare(b)))
      : v,
  )
}

const sameRow = (a: unknown, b: unknown) => stableJson(a) === stableJson(b)

/**
 * Applies one pulled record unless a later local change is pending. Returns
 * whether local data changed: this device's own rows coming back from the
 * server change nothing, so they don't revalidate the open screen.
 */
async function applyRecord(database: PlainFitDb, record: SyncRecord): Promise<boolean> {
  if (record.table === 'userPrograms') {
    const pending = (await database.syncOutbox.toArray()).filter((e) => e.table === 'userPrograms')
    if (pending.some((e) => localWins(e.modifiedAt, record.modifiedAt))) return false
    await dropOutbox(database, ['userPrograms'])
    if (!record.row) return false
    // Onto the single local row, keeping its id, so there is never a second one.
    const existing = await database.userPrograms.toCollection().first()
    const next = { ...record.row, id: existing?.id ?? crypto.randomUUID() }
    if (sameRow(existing, next)) return false
    await database.userPrograms.put(next)
    return true
  }
  if (record.table === 'userExerciseTypes') {
    // One row, like the program: a pending local change that is later wins,
    // and a tombstone is ignored (the selection is never deleted).
    const pending = (await database.syncOutbox.toArray()).filter((e) => e.table === 'userExerciseTypes')
    if (pending.some((e) => localWins(e.modifiedAt, record.modifiedAt))) return false
    await dropOutbox(database, ['userExerciseTypes'])
    if (!record.row) return false
    const existing = await database.userExerciseTypes.get(SELECTION_ROW_KEY)
    const next: UserExerciseTypesRow = {
      key: SELECTION_ROW_KEY,
      types: record.row.types,
      equipment: record.row.equipment,
      equipmentChangedAt: record.row.equipmentChangedAt,
      picks: record.row.picks,
    }
    // A row saved before the bar (or before picks) lacks those fields: compare it as none.
    const current: UserExerciseTypesRow | null = existing
      ? {
          ...existing,
          equipment: normalizeEquipment(existing.equipment ?? []),
          equipmentChangedAt: existing.equipmentChangedAt ?? null,
          picks: existing.picks ?? [],
        }
      : null
    if (sameRow(current, next)) return false
    await database.userExerciseTypes.put(next)
    return true
  }
  if (record.table === 'userLanguage') {
    // One row, like the selection: a pending local change that is later wins
    // (spec AC22, AC23), and a tombstone is ignored (the choice is never deleted).
    // Only the synced choice changes here; adoptAccountLanguage shows it.
    const pending = (await database.syncOutbox.toArray()).filter((e) => e.table === 'userLanguage')
    if (pending.some((e) => localWins(e.modifiedAt, record.modifiedAt))) return false
    await dropOutbox(database, ['userLanguage'])
    if (!record.row) return false
    const existing = await database.userLanguage.get(LANGUAGE_ROW_KEY)
    const next: UserLanguageRow = { key: LANGUAGE_ROW_KEY, language: record.row.language }
    if (sameRow(existing ?? null, next)) return false
    await database.userLanguage.put(next)
    return true
  }
  const pending = await database.syncOutbox.get([record.table, record.key])
  if (pending && localWins(pending.modifiedAt, record.modifiedAt)) return false
  if (pending) await database.syncOutbox.delete([record.table, record.key])
  const existing = await database.table(record.table).get(record.key)
  if (sameRow(existing ?? null, record.row)) return false
  switch (record.table) {
    case 'placementResults':
      if (record.row) await database.placementResults.put(record.row)
      else await database.placementResults.delete(record.key)
      break
    case 'userChainLevels':
      if (record.row) await database.userChainLevels.put(record.row)
      else await database.userChainLevels.delete(record.key)
      break
    case 'workoutSessions':
      if (record.row) await database.workoutSessions.put(record.row)
      else await database.workoutSessions.delete(record.key)
      break
    case 'sets':
      if (record.row) await database.sets.put(record.row)
      else await database.sets.delete(record.key)
      break
    case 'exerciseTestResults':
      if (record.row) await database.exerciseTestResults.put(record.row)
      else await database.exerciseTestResults.delete(record.key)
      break
  }
  return true
}

/**
 * Applies pulled records in one transaction (AC13, AC15, AC18), only if this
 * device still belongs to `expectUserId` (null: guest data being linked). A
 * sign-out that cleared the device in the meantime makes this write nothing
 * (AC22, AC25). `dropLocalProgram` first removes the local program and chain
 * levels, the selection and their pending changes: the account's program
 * wins (AC15), and its selection with it. The language is not dropped: the
 * later choice wins (Hebrew language support spec AC23).
 */
export async function applyRemote(
  input: {
    expectUserId: string | null
    userId: string
    records: SyncRecord[]
    cursors: Partial<Record<SyncedTable, SyncCursor>>
    dropLocalProgram?: boolean
  },
  database: PlainFitDb = untrackedDb,
): Promise<{ written: boolean; changed: boolean }> {
  return database.transaction(
    'rw',
    [database.syncState, database.syncOutbox, ...syncTables(database)],
    async () => {
      const state = await getSyncState(database)
      if (state.userId !== input.expectUserId) return { written: false, changed: false }
      let changed = false
      if (input.dropLocalProgram) {
        await database.userPrograms.clear()
        await database.userChainLevels.clear()
        // The account's selection wins with its program (exercise types spec AC29).
        await database.userExerciseTypes.clear()
        await dropOutbox(database, ['userPrograms', 'userChainLevels', 'userExerciseTypes'])
        changed = true
      }
      for (const record of input.records) {
        if (await applyRecord(database, record)) changed = true
      }
      await database.syncState.put({
        key: 'state',
        userId: input.userId,
        cursors: { ...state.cursors, ...input.cursors },
      })
      return { written: true, changed }
    },
  )
}

/**
 * Removes the account's data from this device (AC22, AC24, AC25): every synced
 * table, the outbox and the sync state. The settings (sound, and the language
 * on screen) belong to the device and stay (Hebrew language support spec AC25).
 */
export async function clearAccountData(database: PlainFitDb = untrackedDb): Promise<void> {
  await database.transaction(
    'rw',
    [database.syncState, database.syncOutbox, ...syncTables(database)],
    async () => {
      for (const table of SYNCED_TABLES) await database.table(table).clear()
      await database.syncOutbox.clear()
      await database.syncState.clear()
    },
  )
}

/** Workouts in progress, for AC19. */
export async function getActiveSessions(
  database: PlainFitDb = untrackedDb,
): Promise<{ id: string; startedAt: string }[]> {
  const rows = await database.workoutSessions.where('status').equals('active').toArray()
  return rows.map(({ id, startedAt }) => ({ id, startedAt }))
}

/**
 * Whether the device holds training data that a sign-in would merge into the
 * account (email link spec AC15): a program, a placement test, a workout or
 * an exercise test.
 */
export async function hasLocalData(database: PlainFitDb = untrackedDb): Promise<boolean> {
  const counts = await Promise.all([
    database.userPrograms.count(),
    database.placementResults.count(),
    database.workoutSessions.count(),
    database.exerciseTestResults.count(),
  ])
  return counts.some((count) => count > 0)
}
