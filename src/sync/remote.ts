// What the sync engine needs from the server. supabaseRemote.ts implements it
// over supabase-js; tests use an in-memory fake.

import type { SyncCursor, SyncedTable } from '../data/db'
import type { SyncRecord } from '../data/syncRepository'

export interface PulledPage {
  records: SyncRecord[]
  /** The (server time, key) of the last record, for the next page; null if empty. */
  last: SyncCursor | null
}

export interface Remote {
  /** The signed-in user as the server sees it. Throws AuthGoneError if the account or session is gone. */
  currentUserId(): Promise<string>
  /** Upserts records (a null row is a tombstone). The server keeps the later change per record. */
  push(records: SyncRecord[]): Promise<void>
  /** Records changed after `after`, ordered by (server time, key), at most `limit`. */
  pull(table: SyncedTable, after: SyncCursor | null, limit: number): Promise<PulledPage>
  /** Deletes the account and all its data on the server (AC24). */
  deleteAccount(): Promise<void>
  /** Forgets the session on this device. Works offline. */
  signOutLocally(): Promise<void>
}

/** The account or its session no longer exists on the server (AC24). */
export class AuthGoneError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('The account is no longer signed in', options)
    this.name = 'AuthGoneError'
  }
}

/** The server couldn't be reached. */
export class NetworkError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('The server could not be reached', options)
    this.name = 'NetworkError'
  }
}

/** The account's data couldn't be fetched right after sign-in (AC27). */
export class DownloadFailedError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Couldn't get the account's data", options)
    this.name = 'DownloadFailedError'
  }
}
