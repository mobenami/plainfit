import type { SyncStatus } from '../../sync/syncStatus'

/** The sync status lines' keys; the text is in the messages (account.status). */
export type StatusKind = 'synced' | 'syncing' | 'offline' | 'failed'

/** AC21: which status line to show. Pending changes count as syncing (they go up within seconds). */
export function statusKind(status: SyncStatus, online: boolean): StatusKind {
  if (!online || status.state === 'offline') return 'offline'
  if (status.state === 'failed') return 'failed'
  if (status.state === 'syncing' || status.pending > 0) return 'syncing'
  return 'synced'
}
