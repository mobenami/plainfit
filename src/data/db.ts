import { Dexie, type EntityTable, type Table } from 'dexie'
import type { Equipment } from './catalog/types'
import type { ExerciseType } from '../domain/exerciseTypes'
import type { LevelChange, Rating, SessionPlanEntry } from '../domain/workout'
import type { Language } from '../i18n/language'
import { OUTBOX, syncTracking, type OutboxEntry, type SyncedTable } from './syncTracking'

// Local rows have no user id: a guest has no user. Sync (src/sync) adds the
// signed-in user's id on upload. Timestamps are ISO strings.

/** What a retest changed (retest spec AC13). Absent on the onboarding test. */
export interface RetestRecord {
  /**
   * Each test's latest result before this retest ("was" on the result screen),
   * or null if that test was never taken (exercise types spec AC25).
   */
  previous: { pushUpsMax: number | null; squats60s: number | null; plankSec: number | null }
  fromProgramSlug: string
  toProgramSlug: string
  /** Chains that went up, in the new program's slot order. */
  raised: { chain: string; fromLevel: number; toLevel: number }[]
}

export interface PlacementResultRow {
  id: string
  /** null: the test wasn't taken (exercise types spec AC3). Always written, never left out. */
  pushUpsMax: number | null
  squats60s: number | null
  plankSec: number | null
  takenAt: string
  /** Set on a retest only. Not indexed, so adding it needed no new Dexie version. */
  retest?: RetestRecord
  /**
   * A test for a type added on `/exercises` (exercise types spec AC17): it set
   * one chain's level and never decides the program. Not indexed.
   */
  addedType?: true
}

/** One row: the program currently assigned on this device. */
export interface UserProgramRow {
  id: string
  programSlug: string
  startedAt: string
  nextDayCode: string
  /** The last "Not now" on the retest prompt (retest spec AC1). Not indexed. */
  retestDismissedAt?: string
}

export const SELECTION_ROW_KEY = 'selection'

/**
 * The selected exercise types (exercise types spec), one row. No row means all
 * ten types. Never deleted, only replaced, so a missing row is never synced.
 */
export interface UserExerciseTypesRow {
  key: typeof SELECTION_ROW_KEY
  types: ExerciseType[]
  /** The equipment the user has (pull-up bar spec). Missing: none. Not indexed. */
  equipment?: Equipment[]
  /** When `equipment` last changed, or null/missing if never (AC13). Not indexed. */
  equipmentChangedAt?: string | null
  /**
   * The picked exercise slugs (choose individual exercises spec). Missing: none,
   * so every selected type is Automatic. Not indexed.
   */
  picks?: string[]
}

/** One max test of a picked exercise (choose individual exercises spec AC8): the raw result. */
export interface ExerciseTestResultRow {
  id: string
  exerciseSlug: string
  /** Reps or seconds; per side for a per-side exercise (the weaker side). */
  result: number
  takenAt: string
}

export interface UserChainLevelRow {
  chain: string
  level: number
  updatedAt: string
}

/** One workout. `plan` is what the session prescribed, fixed at its start. */
export interface WorkoutSessionRow {
  id: string
  programSlug: string
  dayCode: string
  status: 'active' | 'ended'
  startedAt: string
  endedAt: string | null
  plan: SessionPlanEntry[]
  /** Slot positions skipped with "Too hard / pain" at level 1. */
  skipped: number[]
  /** "Too hard / pain" changes during the session, then the end-of-session changes. */
  levelChanges: LevelChange[]
}

/** One logged set: the raw result. */
export interface SetRow {
  id: string
  sessionId: string
  slotPosition: number
  exerciseSlug: string
  setNumber: number
  target: number
  result: number
  /** The exercise's rating, written to all its sets; null until rated. */
  rating: Rating | null
  createdAt: string
}

/**
 * Device settings, never synced and kept by sign-out: the end-of-timer sound,
 * and the language on screen (Hebrew language support plan: the synced choice
 * is `userLanguage`; this one survives sign-out and holds a change that
 * arrives mid-workout).
 */
export type SettingRow = { key: 'sound'; value: boolean } | { key: 'language'; value: Language }

/** The user's language choice, one synced row keyed LANGUAGE_ROW_KEY (no row = never chosen). */
export interface UserLanguageRow {
  key: typeof LANGUAGE_ROW_KEY
  language: Language
}

export const LANGUAGE_ROW_KEY = 'language'

/** Where sync stands on this device (auth plan). One row, key 'state'. */
export interface SyncStateRow {
  key: 'state'
  /** The account this device's data belongs to; null for a guest. */
  userId: string | null
  /** Per table, the last pulled (server time, key); raw server strings. */
  cursors: Partial<Record<SyncedTable, SyncCursor>>
}

export interface SyncCursor {
  at: string
  key: string
}

export type { OutboxEntry, SyncedTable }

export const DB_NAME = 'plainfit'

/** The synced tables of Dexie version 3, which its upgrade queues. Never change. */
const V3_SYNCED_TABLES: readonly SyncedTable[] = [
  'placementResults',
  'userPrograms',
  'userChainLevels',
  'workoutSessions',
  'sets',
]

export class PlainFitDb extends Dexie {
  placementResults!: EntityTable<PlacementResultRow, 'id'>
  userPrograms!: EntityTable<UserProgramRow, 'id'>
  userChainLevels!: EntityTable<UserChainLevelRow, 'chain'>
  userExerciseTypes!: EntityTable<UserExerciseTypesRow, 'key'>
  exerciseTestResults!: EntityTable<ExerciseTestResultRow, 'id'>
  userLanguage!: EntityTable<UserLanguageRow, 'key'>
  workoutSessions!: EntityTable<WorkoutSessionRow, 'id'>
  sets!: EntityTable<SetRow, 'id'>
  settings!: EntityTable<SettingRow, 'key'>
  syncOutbox!: Table<OutboxEntry, [SyncedTable, string]>
  syncState!: EntityTable<SyncStateRow, 'key'>

  /**
   * `tracked: false` opens the same database without the outbox middleware,
   * for sync's own writes (applying pulled rows, clearing on sign-out), which
   * must not be pushed back.
   */
  constructor(name: string = DB_NAME, options: { tracked?: boolean } = {}) {
    super(name)
    if (options.tracked !== false) this.use(syncTracking)
    // Never edit an existing version: add db.version(n + 1) with an upgrade function.
    this.version(1).stores({
      placementResults: 'id, takenAt',
      userPrograms: 'id',
      userChainLevels: 'chain',
    })
    // Milestone 3: workouts and settings. Roll back with a later version that
    // sets these stores to null; version-1 data is untouched either way.
    this.version(2)
      .stores({
        workoutSessions: 'id, status, endedAt',
        sets: 'id, sessionId, createdAt',
        settings: 'key',
      })
      .upgrade(() => {
        // Nothing to migrate: version 2 only adds empty tables.
      })
    // Milestone 5: sync. Every existing row is queued in the outbox, so a
    // guest's history uploads on first sign-in. Roll back with a later version
    // that sets both stores to null; earlier data is untouched.
    this.version(3)
      .stores({
        [OUTBOX]: '[table+key], modifiedAt',
        syncState: 'key',
      })
      .upgrade(async (tx) => {
        const modifiedAt = new Date().toISOString()
        // The tables that existed in version 3, pinned: a later synced table has
        // no store here, so reading SYNCED_TABLES would break a version 2
        // database upgrading past 3 (exercise types plan, approved deviation).
        for (const table of V3_SYNCED_TABLES) {
          const keys = await tx.table(table).toCollection().primaryKeys()
          await tx
            .table(OUTBOX)
            .bulkPut(keys.map((key): OutboxEntry => ({ table, key: String(key), modifiedAt, rev: crypto.randomUUID() })))
        }
      })
    // Exercise types: the selection, one synced row. Nothing to migrate: the
    // store starts empty and no row means all types, so nothing is queued.
    // Roll back with a later version that sets the store to null.
    this.version(4)
      .stores({ userExerciseTypes: 'key' })
      .upgrade(() => {
        // Nothing to migrate: version 4 only adds an empty table.
      })
    // Hebrew language support: the language choice, one synced row. Nothing to
    // migrate: no row means "never chosen" (spec AC4), so nothing is queued.
    // Roll back with a later version that sets the store to null.
    this.version(5)
      .stores({ userLanguage: 'key' })
      .upgrade(() => {
        // Nothing to migrate: version 5 only adds an empty table.
      })
    // Choose individual exercises: the picked exercises' max tests, synced.
    // Nothing to migrate: the store starts empty, and a selection row without
    // `picks` means none. Roll back with a later version that sets the store to null.
    this.version(6)
      .stores({ exerciseTestResults: 'id, exerciseSlug, takenAt' })
      .upgrade(() => {
        // Nothing to migrate: version 6 only adds an empty table.
      })
  }
}

/** The app's database. Writes to synced tables are queued for sync. */
export const db = new PlainFitDb()

/** The same database for sync's own writes, which are not queued. Used by src/data and as the sync engine's default. */
export const untrackedDb = new PlainFitDb(DB_NAME, { tracked: false })
