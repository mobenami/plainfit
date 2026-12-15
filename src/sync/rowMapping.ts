// Local records (camelCase) ↔ Supabase rows (snake_case) for the synced
// tables. Every timestamp from the server is normalized to toISOString() form:
// PostgREST returns "…+00:00" with microseconds, while progression compares
// ISO strings made on the device (auth plan: timestamps are normalized).

import type { SyncCursor, SyncedTable } from '../data/db'
import type { SyncRecord, SyncRowByTable } from '../data/syncRepository'
import { LANGUAGE_KEY, PROGRAM_KEY, SELECTION_KEY } from '../data/syncRepository'
import { isLanguage, type Language } from '../i18n/language'
import { isExerciseType, isValidSelection, type ExerciseType } from '../domain/exerciseTypes'
import type { LevelChange, Rating, SessionPlanEntry } from '../domain/workout'
import { isEquipment, normalizeEquipment } from '../domain/equipment'
import type { Equipment } from '../data/catalog/types'

export const SERVER_TABLE: Record<SyncedTable, string> = {
  placementResults: 'placement_results',
  userPrograms: 'user_programs',
  userChainLevels: 'user_chain_levels',
  workoutSessions: 'workout_sessions',
  sets: 'sets',
  userExerciseTypes: 'user_exercise_types',
  userLanguage: 'user_languages',
  exerciseTestResults: 'exercise_test_results',
}

/** The column the pull orders by after server time, and the upsert's conflict target. */
export const SERVER_KEY: Record<SyncedTable, { column: string; onConflict: string }> = {
  placementResults: { column: 'id', onConflict: 'id' },
  userPrograms: { column: 'user_id', onConflict: 'user_id' },
  userChainLevels: { column: 'chain', onConflict: 'user_id,chain' },
  workoutSessions: { column: 'id', onConflict: 'id' },
  sets: { column: 'id', onConflict: 'id' },
  userExerciseTypes: { column: 'user_id', onConflict: 'user_id' },
  userLanguage: { column: 'user_id', onConflict: 'user_id' },
  exerciseTestResults: { column: 'id', onConflict: 'id' },
}

/** A row as PostgREST returns it. Values are checked as they're read. */
export type ServerRow = Record<string, unknown>

/** "2026-12-01T10:00:00.123456+00:00" → "2026-12-01T10:00:00.123Z". */
export function normalizeTime(value: string): string {
  const time = Date.parse(value)
  if (Number.isNaN(time)) throw new Error(`Not a timestamp: ${value}`)
  return new Date(time).toISOString()
}

const str = (row: ServerRow, column: string): string => {
  const value = row[column]
  if (typeof value !== 'string') throw new Error(`Column ${column} is not text`)
  return value
}
const num = (row: ServerRow, column: string): number => {
  const value = row[column]
  if (typeof value !== 'number') throw new Error(`Column ${column} is not a number`)
  return value
}
/** A nullable int column: an untaken placement test (exercise types spec AC3). */
const optionalNum = (row: ServerRow, column: string): number | null =>
  row[column] === null || row[column] === undefined ? null : num(row, column)
const time = (row: ServerRow, column: string) => normalizeTime(str(row, column))
const optionalTime = (row: ServerRow, column: string): string | null =>
  row[column] === null || row[column] === undefined ? null : time(row, column)

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * A jsonb array, checked at the sync boundary so a malformed row fails the
 * pull here instead of breaking progression later.
 */
function arrayOf<T>(row: ServerRow, column: string, isItem: (item: unknown) => boolean): T[] {
  const value = row[column]
  if (!Array.isArray(value) || !value.every(isItem)) throw new Error(`Column ${column} has an unexpected shape`)
  // Safe: every item passed the check of the fields progression reads.
  return value as T[]
}

/** The selection's types, checked at the boundary: a non-empty array of known ids. */
function typesOf(row: ServerRow): ExerciseType[] {
  const value = row.types
  // The server checks known ids only; at least one type besides Finishers is checked here.
  if (!Array.isArray(value) || !value.every(isExerciseType) || !isValidSelection(value)) {
    throw new Error('Column types has an unexpected shape')
  }
  return value
}

/** The selection's equipment (pull-up bar spec): known ids; null or missing (an old row) is none. */
function equipmentOf(row: ServerRow): Equipment[] {
  const value = row.equipment
  if (value === null || value === undefined) return []
  if (!Array.isArray(value) || !value.every((e) => typeof e === 'string' && isEquipment(e))) {
    throw new Error('Column equipment has an unexpected shape')
  }
  // The server allows duplicates; store each id once, in display order.
  return normalizeEquipment(value)
}

/**
 * The selection's picks (choose individual exercises spec AC25): text slugs
 * (the server checks they exist); null or missing (an old row) is none.
 */
function picksOf(row: ServerRow): string[] {
  const value = row.picks
  if (value === null || value === undefined) return []
  if (!Array.isArray(value) || !value.every((e) => typeof e === 'string')) {
    throw new Error('Column picks has an unexpected shape')
  }
  return [...new Set(value)]
}

/** A plan entry: the fields progression reads (`topLevel` is optional; pull-up bar spec AC14). */
function isPlanEntry(e: unknown): boolean {
  return (
    isObject(e) && typeof e.position === 'number' && typeof e.target === 'number' &&
    (e.topLevel === undefined || typeof e.topLevel === 'number')
  )
}

/** The language, checked at the boundary: 'en' or 'he' (Hebrew language support plan). */
function languageOf(row: ServerRow): Language {
  const value = row.language
  if (!isLanguage(value)) throw new Error('Column language has an unexpected value')
  return value
}

function retestOf(value: unknown): NonNullable<SyncRowByTable['placementResults']['retest']> {
  if (
    !isObject(value) || !isObject(value.previous) || typeof value.fromProgramSlug !== 'string' ||
    typeof value.toProgramSlug !== 'string' || !Array.isArray(value.raised)
  ) {
    throw new Error('Column retest has an unexpected shape')
  }
  // Safe: the fields the retest screens read were checked above.
  return value as unknown as NonNullable<SyncRowByTable['placementResults']['retest']>
}

/** The record's key in local terms. */
function keyOf(table: SyncedTable, row: ServerRow): string {
  if (table === 'userPrograms') return PROGRAM_KEY
  if (table === 'userExerciseTypes') return SELECTION_KEY
  if (table === 'userLanguage') return LANGUAGE_KEY
  return str(row, SERVER_KEY[table].column)
}

/** The local row of a live server row. */
function localRow(table: SyncedTable, row: ServerRow): SyncRowByTable[SyncedTable] {
  switch (table) {
    case 'placementResults': {
      const local: SyncRowByTable['placementResults'] = {
        id: str(row, 'id'),
        pushUpsMax: optionalNum(row, 'push_ups_max'),
        squats60s: optionalNum(row, 'squats_60s'),
        plankSec: optionalNum(row, 'plank_sec'),
        takenAt: time(row, 'taken_at'),
      }
      if (row.retest) local.retest = retestOf(row.retest)
      if (row.added_type === true) local.addedType = true
      return local
    }
    case 'userPrograms': {
      const local: SyncRowByTable['userPrograms'] = {
        programSlug: str(row, 'program_slug'),
        startedAt: time(row, 'started_at'),
        nextDayCode: str(row, 'next_day_code'),
      }
      const dismissed = optionalTime(row, 'retest_dismissed_at')
      if (dismissed) local.retestDismissedAt = dismissed
      return local
    }
    case 'userChainLevels':
      return { chain: str(row, 'chain'), level: num(row, 'level'), updatedAt: time(row, 'level_updated_at') }
    case 'workoutSessions': {
      const status = str(row, 'status')
      if (status !== 'active' && status !== 'ended') throw new Error(`Unknown status ${status}`)
      return {
        id: str(row, 'id'),
        programSlug: str(row, 'program_slug'),
        dayCode: str(row, 'day_code'),
        status,
        startedAt: time(row, 'started_at'),
        endedAt: optionalTime(row, 'ended_at'),
        plan: arrayOf<SessionPlanEntry>(row, 'plan', isPlanEntry),
        skipped: arrayOf<number>(row, 'skipped', (e) => typeof e === 'number'),
        levelChanges: arrayOf<LevelChange>(row, 'level_changes', (e) => isObject(e) && typeof e.position === 'number'),
      }
    }
    case 'sets':
      return {
        id: str(row, 'id'),
        sessionId: str(row, 'session_id'),
        slotPosition: num(row, 'slot_position'),
        exerciseSlug: str(row, 'exercise_slug'),
        setNumber: num(row, 'set_number'),
        target: num(row, 'target'),
        result: num(row, 'result'),
        // Safe: the column's check constraint allows only these values or null.
        rating: (row.rating ?? null) as Rating | null,
        createdAt: time(row, 'created_at'),
      }
    case 'userExerciseTypes':
      return {
        types: typesOf(row),
        equipment: equipmentOf(row),
        equipmentChangedAt: optionalTime(row, 'equipment_changed_at'),
        picks: picksOf(row),
      }
    case 'userLanguage':
      return { language: languageOf(row) }
    case 'exerciseTestResults':
      return {
        id: str(row, 'id'),
        exerciseSlug: str(row, 'exercise_slug'),
        result: num(row, 'result'),
        takenAt: time(row, 'taken_at'),
      }
  }
}

/** A pulled server row as a local record, plus its raw cursor (server time kept exact). */
export function fromServer(table: SyncedTable, row: ServerRow): { record: SyncRecord; cursor: SyncCursor } {
  const key = keyOf(table, row)
  const modifiedAt = time(row, 'modified_at')
  // Safe: localRow returns the row type that belongs to `table`.
  const record = {
    table,
    key,
    modifiedAt,
    row: row.deleted === true ? null : localRow(table, row),
  } as SyncRecord
  return { record, cursor: { at: str(row, 'server_updated_at'), key: str(row, SERVER_KEY[table].column) } }
}

/** A record as a server row for upsert. A null row becomes a tombstone (key columns only). */
export function toServer(record: SyncRecord, userId: string): ServerRow {
  const base: ServerRow = { user_id: userId, modified_at: record.modifiedAt, deleted: record.row === null }
  switch (record.table) {
    case 'placementResults': {
      const r = record.row
      // added_type is not null: the upsert sends missing columns as null, so a
      // tombstone carries it too.
      if (!r) return { ...base, id: record.key, added_type: false }
      return {
        ...base, id: r.id, push_ups_max: r.pushUpsMax, squats_60s: r.squats60s, plank_sec: r.plankSec,
        taken_at: r.takenAt, retest: r.retest ?? null, added_type: r.addedType === true,
      }
    }
    case 'userPrograms': {
      const r = record.row
      if (!r) throw new Error('A program is never deleted on the server')
      return {
        ...base, program_slug: r.programSlug, started_at: r.startedAt, next_day_code: r.nextDayCode,
        retest_dismissed_at: r.retestDismissedAt ?? null,
      }
    }
    case 'userChainLevels': {
      const r = record.row
      if (!r) return { ...base, chain: record.key }
      return { ...base, chain: r.chain, level: r.level, level_updated_at: r.updatedAt }
    }
    case 'workoutSessions': {
      const r = record.row
      if (!r) return { ...base, id: record.key }
      return {
        ...base, id: r.id, program_slug: r.programSlug, day_code: r.dayCode, status: r.status,
        started_at: r.startedAt, ended_at: r.endedAt, plan: r.plan, skipped: r.skipped, level_changes: r.levelChanges,
      }
    }
    case 'sets': {
      const r = record.row
      if (!r) return { ...base, id: record.key }
      return {
        ...base, id: r.id, session_id: r.sessionId, slot_position: r.slotPosition, exercise_slug: r.exerciseSlug,
        set_number: r.setNumber, target: r.target, result: r.result, rating: r.rating, created_at: r.createdAt,
      }
    }
    case 'userExerciseTypes': {
      const r = record.row
      // Never deleted locally (exercise types plan, decision 1), so never a tombstone.
      if (!r) throw new Error('The exercise types selection is never deleted on the server')
      return {
        ...base, types: r.types, equipment: r.equipment, equipment_changed_at: r.equipmentChangedAt, picks: r.picks,
      }
    }
    case 'userLanguage': {
      const r = record.row
      // Never deleted locally, so never a tombstone.
      if (!r) throw new Error('The language choice is never deleted on the server')
      return { ...base, language: r.language }
    }
    case 'exerciseTestResults': {
      const r = record.row
      if (!r) return { ...base, id: record.key }
      return { ...base, id: r.id, exercise_slug: r.exerciseSlug, result: r.result, taken_at: r.takenAt }
    }
  }
}

/**
 * The pull's filter for rows after a cursor. An overlap start (key '') is
 * "from this server time on", because the key columns are uuids and Postgres
 * rejects comparing a uuid with ''. Otherwise (server time, key) > cursor,
 * with values quoted, as timestamps hold ':' and '+'.
 */
export function cursorFilter(
  after: SyncCursor | null,
  keyColumn: string,
): { kind: 'from'; at: string } | { kind: 'after'; expression: string } | null {
  if (!after) return null
  if (after.key === '') return { kind: 'from', at: after.at }
  return {
    kind: 'after',
    expression: `server_updated_at.gt."${after.at}",and(server_updated_at.eq."${after.at}",${keyColumn}.gt."${after.key}")`,
  }
}
