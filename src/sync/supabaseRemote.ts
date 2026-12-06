// The sync engine's Remote over supabase-js.

import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type { SyncCursor, SyncedTable } from '../data/db'
import type { SyncRecord } from '../data/syncRepository'
import { SYNCED_TABLES } from '../data/syncTracking'
import { isNetworkError } from './authErrors'
import { getClient } from './client'
import { AuthGoneError, NetworkError, type PulledPage, type Remote } from './remote'
import { fromServer, SERVER_KEY, SERVER_TABLE, toServer, type ServerRow } from './rowMapping'

/** Turns a PostgREST error into the engine's errors. postgrest-js reports a failed fetch as status 0, not a throw. */
function failure(error: PostgrestError, status: number): Error {
  if (status === 0 || error.message.includes('fetch')) return new NetworkError({ cause: error })
  // The user row is gone (account deleted elsewhere): every write breaks the user_id foreign key.
  if (status === 401 || (error.code === '23503' && error.message.includes('user_id_fkey'))) {
    return new AuthGoneError({ cause: error })
  }
  return new Error(`Sync request failed: ${error.code}`, { cause: error })
}

function rethrow(error: unknown): never {
  if (isNetworkError(error)) throw new NetworkError({ cause: error })
  throw error
}

async function userIdOf(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getUser().catch(rethrow)
  if (error) {
    if (error.name === 'AuthRetryableFetchError') throw new NetworkError({ cause: error })
    throw new AuthGoneError({ cause: error })
  }
  return data.user.id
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
        const { error, status } = await client
          .from(SERVER_TABLE[table])
          .upsert(rows, { onConflict: SERVER_KEY[table].onConflict, defaultToNull: true })
        if (error) throw failure(error, status)
      }
    },
    pull: async (table: SyncedTable, after: SyncCursor | null, limit: number): Promise<PulledPage> => {
      const keyColumn = SERVER_KEY[table].column
      let query = client.from(SERVER_TABLE[table]).select('*')
      if (after) {
        // (server_updated_at, key) > after; values quoted, as timestamps hold ':' and '+'.
        query = query.or(
          `server_updated_at.gt."${after.at}",and(server_updated_at.eq."${after.at}",${keyColumn}.gt."${after.key}")`,
        )
      }
      const { data, error, status } = await query
        .order('server_updated_at')
        .order(keyColumn)
        .limit(limit)
      if (error) throw failure(error, status)
      // Safe: select('*') on these tables returns plain JSON objects.
      const mapped = (data as ServerRow[]).map((row) => fromServer(table, row))
      return { records: mapped.map((m) => m.record), last: mapped.at(-1)?.cursor ?? null }
    },
    deleteAccount: async () => {
      const { error, status } = await client.rpc('delete_my_account')
      if (error) throw failure(error, status)
    },
    signOutLocally: async () => {
      // Local scope: no request, so it works offline. It clears the stored session even on error.
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
    },
  }
}
