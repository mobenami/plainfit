// Two-way sync (auth spec AC12-AC19, AC22, AC24, AC25, AC27). Pushes the
// outbox, pulls what changed on the server, and applies the merge rules. It
// reaches the server only through `Remote`, so it is tested with a fake.

import { db as defaultDb, untrackedDb, type PlainFitDb, type SyncCursor, type SyncedTable } from '../data/db'
import {
  applyRemote,
  clearAccountData,
  countPendingChanges,
  getActiveSessions,
  getPendingChanges,
  getSyncState,
  markPushed,
  type SyncRecord,
} from '../data/syncRepository'
import { SYNCED_TABLES } from '../data/syncTracking'
import { endSession } from '../data/workoutRepository'
import { sessionsToEnd } from '../domain/sync'
import { AuthGoneError, DownloadFailedError, NetworkError, type Remote } from './remote'
import { emitSyncEvent, setSyncStatus } from './syncStatus'

/** Rows per pull request; below the server's 1000-row cap. */
export const PAGE_SIZE = 500
/** Each pull re-reads this much before the cursor, for transactions that committed late. */
export const PULL_OVERLAP_MS = 2 * 60 * 1000

/** A sign-out stopped the sync; nothing more is written. */
class StoppedError extends Error {
  constructor() {
    super('Sync stopped for sign-out')
    this.name = 'StoppedError'
  }
}

export interface SyncEngine {
  /** Push then pull, if this device belongs to an account. Never throws; reports through the status. */
  sync(): Promise<void>
  /** First sync after a sign-in: merge and download. Throws DownloadFailedError if the download fails (AC27). */
  syncAfterSignIn(userId: string): Promise<void>
  /** Stops any sync, forgets the session and removes the account's data from this device (AC22). */
  signOutAndClear(): Promise<void>
  /** Deletes the account on the server, then signs out as above (AC24). Throws if the delete fails. */
  deleteAccount(): Promise<void>
  /** Updates the pending count in the status (AC23). */
  refreshPending(): Promise<void>
}

export function createSyncEngine(deps: {
  remote: () => Promise<Remote>
  db?: PlainFitDb
  untracked?: PlainFitDb
  now?: () => Date
}): SyncEngine {
  const tracked = deps.db ?? defaultDb
  const untracked = deps.untracked ?? untrackedDb
  const now = deps.now ?? (() => new Date())

  let running: Promise<void> | null = null
  let again = false
  let stopping = false

  const checkStop = () => {
    if (stopping) throw new StoppedError()
  }

  async function refreshPending() {
    setSyncStatus({ pending: await countPendingChanges(untracked) })
  }

  /** Every page of every table changed after the cursors (or everything, without them). */
  async function pullAll(
    remote: Remote,
    from: Partial<Record<SyncedTable, SyncCursor>>,
  ): Promise<{ records: SyncRecord[]; cursors: Partial<Record<SyncedTable, SyncCursor>> }> {
    const records: SyncRecord[] = []
    const cursors: Partial<Record<SyncedTable, SyncCursor>> = {}
    for (const table of SYNCED_TABLES) {
      const stored = from[table]
      let after: SyncCursor | null = stored
        ? { at: new Date(Date.parse(stored.at) - PULL_OVERLAP_MS).toISOString(), key: '' }
        : null
      for (;;) {
        checkStop()
        const page = await remote.pull(table, after, PAGE_SIZE)
        records.push(...page.records)
        if (page.last) after = page.last
        if (page.records.length < PAGE_SIZE) break
      }
      // Never move a cursor back: an overlap pull that found nothing keeps the stored one.
      const next = nextCursor(after, stored)
      if (next) cursors[table] = next
    }
    return { records, cursors }
  }

  /** AC19: end all but the latest workout in progress, as "End workout" would. */
  async function resolveActiveSessions() {
    for (const id of sessionsToEnd(await getActiveSessions(untracked))) {
      await endSession(id, now(), tracked)
    }
  }

  async function syncOnce(userId: string) {
    const remote = await deps.remote()
    if ((await remote.currentUserId()) !== userId) throw new AuthGoneError()
    checkStop()
    const { entries, records } = await getPendingChanges(untracked)
    if (entries.length > 0) {
      if (records.length > 0) await remote.push(records)
      await markPushed(entries, untracked)
    }
    checkStop()
    const state = await getSyncState(untracked)
    const pulled = await pullAll(remote, state.cursors)
    checkStop()
    const result = await applyRemote(
      { expectUserId: userId, userId, records: pulled.records, cursors: pulled.cursors },
      untracked,
    )
    if (!result.written) return
    await resolveActiveSessions()
    if (result.changed) emitSyncEvent('changed')
  }

  async function forgetDevice() {
    // Data first: supabase-js then emits SIGNED_OUT, and its handler finds
    // nothing left to clear (no second sign-out).
    await clearAccountData(untracked)
    const remote = await deps.remote()
    await remote.signOutLocally()
    await refreshPending()
    setSyncStatus({ state: 'idle' })
  }

  /** Never throws: every outcome ends in the status (AC21) or a sync event. */
  async function runSync() {
    try {
      const { userId } = await getSyncState(untracked)
      if (!userId) return
      setSyncStatus({ state: 'syncing' })
      try {
        await syncOnce(userId)
        setSyncStatus({ state: 'idle' })
      } catch (error) {
        if (error instanceof StoppedError) return
        if (!(error instanceof AuthGoneError)) {
          setSyncStatus({ state: error instanceof NetworkError ? 'offline' : 'failed' })
          return
        }
        // The server confirmed the account or session is gone (AC24).
        await forgetDevice()
        emitSyncEvent('signed-out')
      } finally {
        await refreshPending()
      }
    } catch {
      // Local storage failed (reading the state, clearing, counting). Data on
      // the device is as it was; the status says sync failed.
      setSyncStatus({ state: 'failed' })
    }
  }

  async function sync(): Promise<void> {
    if (stopping) return
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      do {
        again = false
        await runSync()
      } while (again && !stopping)
    })().finally(() => {
      running = null
    })
    return running
  }

  async function waitForRunning() {
    // A stopped sync resolves; its errors were already reported in runSync.
    if (running) await running
  }

  async function syncAfterSignIn(userId: string): Promise<void> {
    stopping = false
    await waitForRunning()
    const state = await getSyncState(untracked)
    // Another account's data never merges into this one (AC25).
    if (state.userId !== null && state.userId !== userId) await clearAccountData(untracked)
    const sameUser = state.userId === userId
    setSyncStatus({ state: 'syncing' })
    let pulled: Awaited<ReturnType<typeof pullAll>>
    try {
      pulled = await pullAll(await deps.remote(), {})
    } catch (error) {
      // Nothing local has changed yet (AC27).
      setSyncStatus({ state: error instanceof NetworkError ? 'offline' : 'failed' })
      throw new DownloadFailedError({ cause: error })
    }
    const accountHasProgram = pulled.records.some((r) => r.table === 'userPrograms' && r.row !== null)
    const applied = await applyRemote(
      {
        expectUserId: sameUser ? userId : null,
        userId,
        records: pulled.records,
        cursors: pulled.cursors,
        dropLocalProgram: !sameUser && accountHasProgram,
      },
      untracked,
    )
    await resolveActiveSessions()
    setSyncStatus({ state: 'idle' })
    // The account's data reaches the open screen now, not at the next tap:
    // its language among it (Hebrew language support spec AC23).
    if (applied.changed) emitSyncEvent('changed')
    // Upload the rest (this device's workouts and tests). A failure here leaves
    // the user signed in, with the status showing it (AC21).
    await sync()
  }

  async function signOutAndClear(): Promise<void> {
    stopping = true
    try {
      await waitForRunning()
      await forgetDevice()
    } finally {
      // Even if clearing failed, later syncs mustn't stay stopped.
      stopping = false
    }
  }

  async function deleteAccount(): Promise<void> {
    const remote = await deps.remote()
    await remote.deleteAccount()
    await signOutAndClear()
  }

  return { sync, syncAfterSignIn, signOutAndClear, deleteAccount, refreshPending }
}

function nextCursor(after: SyncCursor | null, stored: SyncCursor | undefined): SyncCursor | null {
  if (!after) return stored ?? null
  if (!stored) return after
  // An overlap start (key '') that found nothing is earlier than the stored cursor.
  return after.key === '' ? stored : after
}
