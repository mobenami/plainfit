// When sync runs (auth spec AC16, AC17): on start, when the network returns,
// when the app comes back to the foreground, and shortly after each local
// change. Also the startup check that a session which ended elsewhere leaves
// no data behind (AC22, AC24, AC25).

import { clearAccountData, getSyncState } from '../data/syncRepository'
import { onOutboxChanged } from '../data/syncTracking'
import { setSupabaseSignedOutHandler, storedSessionUser } from './client'
import { DownloadFailedError } from './remote'
import { getSupabaseRemote } from './supabaseRemote'
import { createSyncEngine, type SyncEngine } from './syncEngine'
import { emitSyncEvent, setSyncStatus } from './syncStatus'

/** The app's sync engine. */
export const engine: SyncEngine = createSyncEngine({ remote: getSupabaseRemote })

/** Wait after the last local change before syncing, so a burst of writes goes up together. */
export const DEBOUNCE_MS = 2000

/**
 * Runs before the router loads. If this device holds an account's data but no
 * session is stored any more (supabase-js removed it, or storage was partly
 * cleared), the data is removed: the account is signed out here.
 */
export async function prepareSync(): Promise<void> {
  const { userId } = await getSyncState()
  if (userId !== null && storedSessionUser() === null) await clearAccountData()
}

interface SyncEnvironment {
  engine: SyncEngine
  window: Window
  document: Document
  isOnline: () => boolean
}

/** Starts the triggers. Returns a function that stops them. */
export function startSync(env: SyncEnvironment = defaultEnvironment()): () => void {
  const signedIn = () => storedSessionUser() !== null
  let timer: ReturnType<typeof setTimeout> | null = null

  const run = () => {
    const user = storedSessionUser()
    if (!user) return
    if (!env.isOnline()) {
      setSyncStatus({ state: 'offline' })
      return
    }
    void (async () => {
      // Signed in but never linked: the first download failed (AC27) or the
      // app closed before it finished. Finish it now, so guest data uploads
      // and the account's data arrives.
      if ((await getSyncState()).userId === null) {
        await env.engine.syncAfterSignIn(user.id).catch((error: unknown) => {
          // The engine already set the status to failed or offline; the
          // account screen offers "Try again".
          if (!(error instanceof DownloadFailedError)) setSyncStatus({ state: 'failed' })
        })
        return
      }
      await env.engine.sync()
    })()
  }

  setSupabaseSignedOutHandler(() => {
    void (async () => {
      // Our own sign-out clears first, so there is nothing left to do then.
      if ((await getSyncState()).userId === null) return
      await env.engine.signOutAndClear()
      emitSyncEvent('signed-out')
    })()
  })

  const onOnline = () => run()
  const onOffline = () => {
    if (signedIn()) setSyncStatus({ state: 'offline' })
  }
  const onVisible = () => {
    if (env.document.visibilityState === 'visible') run()
  }
  const stopOutbox = onOutboxChanged(() => {
    void env.engine.refreshPending()
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      run()
    }, DEBOUNCE_MS)
  })

  env.window.addEventListener('online', onOnline)
  env.window.addEventListener('offline', onOffline)
  env.document.addEventListener('visibilitychange', onVisible)
  void env.engine.refreshPending()
  run()

  return () => {
    if (timer) clearTimeout(timer)
    stopOutbox()
    env.window.removeEventListener('online', onOnline)
    env.window.removeEventListener('offline', onOffline)
    env.document.removeEventListener('visibilitychange', onVisible)
  }
}

function defaultEnvironment(): SyncEnvironment {
  return { engine, window, document, isOnline: () => navigator.onLine }
}
