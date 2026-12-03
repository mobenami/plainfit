import { Dexie, type EntityTable } from 'dexie'

// Local rows have no user id: a guest has no user. Milestone 5 attaches
// user_id when it uploads them. Timestamps are ISO strings.

export interface PlacementResultRow {
  id: string
  pushUpsMax: number
  squats60s: number
  plankSec: number
  takenAt: string
}

/** One row: the program currently assigned on this device. */
export interface UserProgramRow {
  id: string
  programSlug: string
  startedAt: string
  nextDayCode: string
}

export interface UserChainLevelRow {
  chain: string
  level: number
  updatedAt: string
}

export const DB_NAME = 'plainfit'

export class PlainFitDb extends Dexie {
  placementResults!: EntityTable<PlacementResultRow, 'id'>
  userPrograms!: EntityTable<UserProgramRow, 'id'>
  userChainLevels!: EntityTable<UserChainLevelRow, 'chain'>

  constructor(name: string = DB_NAME) {
    super(name)
    // Never edit an existing version: add db.version(n + 1) with an upgrade function.
    this.version(1).stores({
      placementResults: 'id, takenAt',
      userPrograms: 'id',
      userChainLevels: 'chain',
    })
  }
}

export const db = new PlainFitDb()
