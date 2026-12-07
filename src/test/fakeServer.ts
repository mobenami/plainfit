// An in-memory server for sync tests. It behaves like the Supabase tables:
// one store per user, the later change wins per record, every row in one push
// gets the same server time, and a pull returns at most 1000 rows.

import type { SyncCursor, SyncedTable } from '../data/db'
import type { SyncRecord } from '../data/syncRepository'
import { localWins } from '../domain/sync'
import { AuthGoneError, NetworkError, type PulledPage, type Remote } from '../sync/remote'

interface Stored {
  record: SyncRecord
  at: string
}

const after = (a: { at: string; key: string }, b: SyncCursor) =>
  a.at > b.at || (a.at === b.at && a.key > b.key)

export class FakeServer {
  private readonly users = new Map<string, Map<string, Stored>>()
  private clock = Date.parse('2026-12-01T00:00:00.000Z')
  /** How many records each push sent, in order. */
  readonly pushes: number[] = []
  offline = false
  failPush = false
  failPull = false
  /** If set, pull waits for it before answering (to test a sign-out mid-pull). */
  pullGate: Promise<void> | null = null

  private store(userId: string) {
    let store = this.users.get(userId)
    if (!store) {
      store = new Map()
      this.users.set(userId, store)
    }
    return store
  }

  exists(userId: string) {
    return this.users.has(userId)
  }

  createUser(userId: string) {
    this.store(userId)
  }

  deleteUser(userId: string) {
    this.users.delete(userId)
  }

  rows(userId: string, table: SyncedTable): SyncRecord[] {
    return [...this.store(userId).values()].map((s) => s.record).filter((r) => r.table === table)
  }

  push(userId: string, records: SyncRecord[]) {
    this.clock += 1000
    // One statement: every row gets the same server time.
    const at = new Date(this.clock).toISOString()
    const store = this.store(userId)
    for (const record of records) {
      const id = `${record.table}:${record.key}`
      const existing = store.get(id)
      if (existing && !localWins(record.modifiedAt, existing.record.modifiedAt)) continue
      store.set(id, { record, at })
    }
    this.pushes.push(records.length)
  }

  pull(userId: string, table: SyncedTable, from: SyncCursor | null, limit: number): PulledPage {
    const rows = [...this.store(userId).values()]
      .filter((s) => s.record.table === table)
      .map((s) => ({ ...s, key: s.record.key }))
      .filter((s) => !from || after(s, from))
      .toSorted((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key))
      .slice(0, Math.min(limit, 1000))
    const last = rows.at(-1)
    return { records: rows.map((r) => r.record), last: last ? { at: last.at, key: last.key } : null }
  }

  /** A Remote for one signed-in device. */
  remote(userId: string): Remote {
    const check = () => {
      if (this.offline) throw new NetworkError()
      if (!this.exists(userId)) throw new AuthGoneError()
    }
    return {
      currentUserId: async () => {
        check()
        return userId
      },
      push: async (records) => {
        check()
        if (this.failPush) throw new Error('push failed')
        this.push(userId, records)
      },
      pull: async (table, from, limit) => {
        if (this.pullGate) await this.pullGate
        check()
        if (this.failPull) throw new Error('pull failed')
        return this.pull(userId, table, from, limit)
      },
      deleteAccount: async () => {
        check()
        this.deleteUser(userId)
      },
      signOutLocally: async () => {},
    }
  }
}
