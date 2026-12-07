// The sync engine's Remote over supabase-js.

import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type { SyncCursor, SyncedTable } from '../data/db'
import type { SyncRecord } from '../data/syncRepository'
import { SYNCED_TABLES } from '../data/syncTracking'
import { isAuthGone, isNetworkError } from './authErrors'
import { getClient, storedSessionUser } from './client'
import { AuthGoneError, NetworkError, type PulledPage, type Remote } from './remote'
import { cursorFilter, fromServer, SERVER_KEY, SERVER_TABLE, toServer, type ServerRow } from './rowMapping'

/**
 * The user_id foreign keys, by exact name: a set whose workout is missing
 * breaks `sets_session_owner_fkey`, which must not count as a deleted account.
 */
const OWNER_FKEYS = Object.values(SERVER_TABLE).map((table) => `${table}_owner_fkey`)

/**
 * Turns a PostgREST error into the engine's errors. postgrest-js reports a
 * failed fetch as status 0, not a throw. Only a write that breaks an owner
 * foreign key proves the account is gone (deleted elsewhere); the
 * constraints are named `<table>_owner_fkey` by the user_data_owner_keys migration.
 */
function failure(error: PostgrestError, status: number): Error {
  if (status === 0) return new NetworkError({ cause: error })
  if (error.code === '23503' && OWNER_FKEYS.some((name) => error.message.includes(`"${name}"`))) {
    return new AuthGoneError({ cause: error })
  }
  return new Error(`Sync request failed: ${error.code}`, { cause: error })
}

function rethrow(error: unknown): never {
  if (isNetworkError(error)) throw new NetworkError({ cause: error })
  throw error
}

/** An auth error: network, a confirmed gone account or session, or anything else (a sync failure, data kept). */
function authFailure(error: unknown): Error {
  if (isNetworkError(error)) return new NetworkError({ cause: error })
  if (isAuthGone(error)) return new AuthGoneError({ cause: error })
  return new Error('Auth request failed', { cause: error })
}

async function userIdOf(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getUser().catch(rethrow)
  if (error) throw authFailure(error)
  return data.user.id
}

/**
 * Runs a PostgREST request; on a 401 (an access token the server rejects,
 * e.g. from clock skew) refreshes the session once and retries. A refresh
 * that proves the session gone raises AuthGoneError; a second 401 is a plain
 * failure, so local data is never wiped on a guess.
 */
async function withAuthRetry<T extends { error: PostgrestError | null; status: number }>(
  client: SupabaseClient,
  request: () => PromiseLike<T>,
): Promise<T> {
  const first = await request()
  if (first.status !== 401) return first
  const { error } = await client.auth.refreshSession().catch(rethrow)
  if (error) throw authFailure(error)
  return request()
}

export async function getSupabaseRemote(): Promise<Remote> {
  const client = await getClient()
  let userId: string | null = null

  return {
    currentUserId: async () => {
      userId = await userIdOf(client)
      return userId
    },
    push: async (records: SyncRecord[]) => {
      const owner = userId ?? (await userIdOf(client))
      // In this order, so a set's workout is on the server before the set.
      for (const table of SYNCED_TABLES) {
        const rows = records.filter((r) => r.table === table).map((r) => toServer(r, owner))
        if (rows.length === 0) continue
        const { error, status } = await withAuthRetry(client, () =>
          client.from(SERVER_TABLE[table]).upsert(rows, { onConflict: SERVER_KEY[table].onConflict, defaultToNull: true }),
        )
        if (error) throw failure(error, status)
      }
    },
    pull: async (table: SyncedTable, after: SyncCursor | null, limit: number): Promise<PulledPage> => {
      const keyColumn = SERVER_KEY[table].column
      const filter = cursorFilter(after, keyColumn)
      const { data, error, status } = await withAuthRetry(client, () => {
        let query = client.from(SERVER_TABLE[table]).select('*')
        if (filter?.kind === 'from') query = query.gte('server_updated_at', filter.at)
        if (filter?.kind === 'after') query = query.or(filter.expression)
        return query.order('server_updated_at').order(keyColumn).limit(limit)
      })
      if (error) throw failure(error, status)
      // Safe: select('*') on these tables returns plain JSON objects.
      const mapped = (data as ServerRow[]).map((row) => fromServer(table, row))
      return { records: mapped.map((m) => m.record), last: mapped.at(-1)?.cursor ?? null }
    },
    deleteAccount: async () => {
      const { error, status } = await withAuthRetry(client, () => client.rpc('delete_my_account'))
      if (error) throw failure(error, status)
    },
    signOutLocally: async () => {
      // Local scope removes the stored session first, then asks the server to
      // revoke the refresh token. Offline that request fails, but this device
      // is already signed out, so sign-out still completes (AC22). An error
      // with the session still stored means it didn't sign out.
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error && storedSessionUser() !== null) throw error
    },
  }
}
