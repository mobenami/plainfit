// Records every write to a synced table in `syncOutbox`, so sync can push it
// later (auth plan: "Outbox instead of a timestamp on every row"). A Dexie
// DBCore middleware, so no repository has to remember to do it.
//
// - A readwrite transaction that touches a synced table is widened to include
//   `syncOutbox`, and each add / put / delete / deleteRange writes one outbox
//   entry per key in that same transaction: a rolled-back write leaves none.
// - Listeners hear about it only after the transaction commits.
// - Sync's own writes use a PlainFitDb opened with `{ tracked: false }`.

import type {
  DBCore,
  DBCoreMutateRequest,
  DBCoreTable,
  DBCoreTransaction,
  Middleware,
} from 'dexie'

export const SYNCED_TABLES = [
  'placementResults',
  'userPrograms',
  'userChainLevels',
  'workoutSessions',
  'sets',
  'userExerciseTypes',
  'userLanguage',
  'exerciseTestResults',
] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]

export const OUTBOX = 'syncOutbox'

export interface OutboxEntry {
  table: SyncedTable
  /** The record's local primary key (`id`, or `chain` for levels). */
  key: string
  /** When the record last changed on this device (ISO). The later change wins. */
  modifiedAt: string
  /** Unique per change, so a push only clears the change it read, even within one millisecond. */
  rev: string
}

const isSynced = (name: string): name is SyncedTable =>
  (SYNCED_TABLES as readonly string[]).includes(name)

const listeners = new Set<() => void>()

/** Calls `listener` after each committed transaction that changed the outbox. */
export function onOutboxChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const notified = new WeakSet<DBCoreTransaction>()

function notifyAfterCommit(trans: DBCoreTransaction) {
  if (notified.has(trans)) return
  notified.add(trans)
  // Safe: Dexie's DBCore transaction is the native IDBTransaction underneath.
  const native = trans as unknown as IDBTransaction
  native.addEventListener('complete', () => {
    for (const listener of listeners) listener()
  })
}

/** The keys an add, put or delete touches. */
function keysOf(table: DBCoreTable, req: Exclude<DBCoreMutateRequest, { type: 'deleteRange' }>): unknown[] {
  if (req.type === 'delete') return req.keys
  if (req.keys) return req.keys
  if (req.type === 'put' && req.updates) return req.updates.keys
  const extract = table.schema.primaryKey.extractKey
  if (!extract) throw new Error(`Synced table ${table.name} has an outbound key`)
  return req.values.map((v) => extract(v))
}

export const syncTracking: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'syncTracking',
  create: (down) => ({
    ...down,
    transaction: (stores, mode, options) => {
      const widen = mode === 'readwrite' && stores.some(isSynced) && !stores.includes(OUTBOX)
      return down.transaction(widen ? [...stores, OUTBOX] : stores, mode, options)
    },
    table: (name) => {
      const table = down.table(name)
      if (!isSynced(name)) return table
      return {
        ...table,
        // Promise chains, not await: Dexie tracks the current transaction
        // through its own promises, and an await inside middleware loses it.
        mutate: (req) => {
          const record = (keys: unknown[], failures: Record<number, Error>) => {
            const modifiedAt = new Date().toISOString()
            const entries: OutboxEntry[] = keys
              .filter((_, i) => !(i in failures))
              .map((key) => ({ table: name, key: String(key), modifiedAt, rev: crypto.randomUUID() }))
            if (entries.length === 0) return Promise.resolve()
            notifyAfterCommit(req.trans)
            // Looked up here, not when the table is wrapped: during the version 3
            // upgrade the store doesn't exist yet when tables are first read.
            return down.table(OUTBOX).mutate({ type: 'put', trans: req.trans, values: entries })
          }
          if (req.type === 'deleteRange') {
            // clear() and range deletes: read the keys first, in the same transaction.
            const query = { index: table.schema.primaryKey, range: req.range }
            return table
              .query({ trans: req.trans, values: false, query })
              .then((found) => table.mutate(req).then((res) => record(found.result, {}).then(() => res)))
          }
          const keys = keysOf(table, req)
          return table.mutate(req).then((res) => record(keys, res.failures).then(() => res))
        },
      }
    },
  }),
}
