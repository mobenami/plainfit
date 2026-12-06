import { Dexie, type EntityTable } from 'dexie'
import type { LevelChange, Rating, SessionPlanEntry } from '../domain/workout'

// Local rows have no user id: a guest has no user. Milestone 5 attaches
// user_id when it uploads them. Timestamps are ISO strings.

/** What a retest changed (retest spec AC13). Absent on the onboarding test. */
export interface RetestRecord {
  /** The placement results before this retest ("was" on the result screen). */
  previous: { pushUpsMax: number; squats60s: number; plankSec: number }
  fromProgramSlug: string
  toProgramSlug: string
  /** Chains that went up, in the new program's slot order. */
  raised: { chain: string; fromLevel: number; toLevel: number }[]
}

export interface PlacementResultRow {
  id: string
  pushUpsMax: number
  squats60s: number
  plankSec: number
  takenAt: string
  /** Set on a retest only. Not indexed, so adding it needed no new Dexie version. */
  retest?: RetestRecord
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

export interface SettingRow {
  key: 'sound'
  value: boolean
}

export const DB_NAME = 'plainfit'

export class PlainFitDb extends Dexie {
  placementResults!: EntityTable<PlacementResultRow, 'id'>
  userPrograms!: EntityTable<UserProgramRow, 'id'>
  userChainLevels!: EntityTable<UserChainLevelRow, 'chain'>
  workoutSessions!: EntityTable<WorkoutSessionRow, 'id'>
  sets!: EntityTable<SetRow, 'id'>
  settings!: EntityTable<SettingRow, 'key'>

  constructor(name: string = DB_NAME) {
    super(name)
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
  }
}

export const db = new PlainFitDb()
