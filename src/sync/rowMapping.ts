// Local records (camelCase) ↔ Supabase rows (snake_case) for the five synced
// tables. Every timestamp from the server is normalized to toISOString() form:
// PostgREST returns "…+00:00" with microseconds, while progression compares
// ISO strings made on the device (auth plan: timestamps are normalized).

import type { SyncCursor, SyncedTable } from '../data/db'
import type { SyncRecord, SyncRowByTable } from '../data/syncRepository'
import { PROGRAM_KEY } from '../data/syncRepository'
import type { LevelChange, Rating, SessionPlanEntry } from '../domain/workout'

export const SERVER_TABLE: Record<SyncedTable, string> = {
  placementResults: 'placement_results',
  userPrograms: 'user_programs',
  userChainLevels: 'user_chain_levels',
  workoutSessions: 'workout_sessions',
  sets: 'sets',
}

/** The column the pull orders by after server time, and the upsert's conflict target. */
export const SERVER_KEY: Record<SyncedTable, { column: string; onConflict: string }> = {
  placementResults: { column: 'id', onConflict: 'id' },
  userPrograms: { column: 'user_id', onConflict: 'user_id' },
  userChainLevels: { column: 'chain', onConflict: 'user_id,chain' },
  workoutSessions: { column: 'id', onConflict: 'id' },
  sets: { column: 'id', onConflict: 'id' },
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
const time = (row: ServerRow, column: string) => normalizeTime(str(row, column))
const optionalTime = (row: ServerRow, column: string): string | null =>
  row[column] === null || row[column] === undefined ? null : time(row, column)

/** The record's key in local terms. */
function keyOf(table: SyncedTable, row: ServerRow): string {
  if (table === 'userPrograms') return PROGRAM_KEY
  return str(row, SERVER_KEY[table].column)
}

/** The local row of a live server row. */
function localRow(table: SyncedTable, row: ServerRow): SyncRowByTable[SyncedTable] {
  switch (table) {
    case 'placementResults': {
      const local: SyncRowByTable['placementResults'] = {
        id: str(row, 'id'),
        pushUpsMax: num(row, 'push_ups_max'),
        squats60s: num(row, 'squats_60s'),
        plankSec: num(row, 'plank_sec'),
        takenAt: time(row, 'taken_at'),
      }
      // Safe: the column holds exactly what toServer wrote from a RetestRecord.
      if (row.retest) local.retest = row.retest as NonNullable<SyncRowByTable['placementResults']['retest']>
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
        // Safe: these jsonb columns hold exactly what toServer wrote from the local row.
        plan: row.plan as SessionPlanEntry[],
        skipped: row.skipped as number[],
        levelChanges: row.level_changes as LevelChange[],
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
      if (!r) return { ...base, id: record.key }
      return {
        ...base, id: r.id, push_ups_max: r.pushUpsMax, squats_60s: r.squats60s, plank_sec: r.plankSec,
        taken_at: r.takenAt, retest: r.retest ?? null,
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
  }
}
