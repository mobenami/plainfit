// Sync status for the account screen (AC21), and sync events for the app
// shell. No Supabase import, so screens and hooks can read it.

export type SyncState = 'idle' | 'syncing' | 'offline' | 'failed'

export interface SyncStatus {
  state: SyncState
  /** Local changes not yet uploaded (AC23). */
  pending: number
}

export type SyncEvent = 'changed' | 'signed-out'

let status: SyncStatus = { state: 'idle', pending: 0 }
const statusListeners = new Set<() => void>()
const eventListeners = new Set<(event: SyncEvent) => void>()

export function getSyncStatus(): SyncStatus {
  return status
}

export function setSyncStatus(next: Partial<SyncStatus>): void {
  const merged = { ...status, ...next }
  if (merged.state === status.state && merged.pending === status.pending) return
  status = merged
  for (const listener of statusListeners) listener()
}

export function subscribeSyncStatus(listener: () => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

/** 'changed': a pull changed local data (AC16). 'signed-out': the account ended elsewhere (AC24). */
export function onSyncEvent(listener: (event: SyncEvent) => void): () => void {
  eventListeners.add(listener)
  return () => eventListeners.delete(listener)
}

export function emitSyncEvent(event: SyncEvent): void {
  for (const listener of eventListeners) listener(event)
}
