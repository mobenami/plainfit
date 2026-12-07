import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { untrackedDb } from '../data/db'
import { getSyncState } from '../data/syncRepository'
import { AUTH_STORAGE_KEY } from './client'
import type { SyncEngine } from './syncEngine'
import { getSyncStatus, setSyncStatus } from './syncStatus'

const outbox = vi.hoisted(() => ({ listener: null as null | (() => void) }))
vi.mock('../data/syncTracking', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/syncTracking')>()),
  onOutboxChanged: (listener: () => void) => {
    outbox.listener = listener
    return () => {
      outbox.listener = null
    }
  },
}))

const { DEBOUNCE_MS, prepareSync, startSync } = await import('./startSync')

const signIn = () =>
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: { id: 'u1', email: 'a@example.test' } }))
/** Signed in, with this device's data already linked to the account. */
const signInLinked = async () => {
  signIn()
  await untrackedDb.syncState.put({ key: 'state', userId: 'u1', cursors: {} })
}

function fakeEngine() {
  return {
    sync: vi.fn(async () => {}),
    syncAfterSignIn: vi.fn(async () => {}),
    signOutAndClear: vi.fn(async () => {}),
    deleteAccount: vi.fn(async () => {}),
    refreshPending: vi.fn(async () => {}),
  } satisfies SyncEngine
}

let stop: () => void = () => {}
let online = true

beforeEach(() => {
  online = true
})

afterEach(() => {
  stop()
  vi.useRealTimers()
  localStorage.clear()
  setSyncStatus({ state: 'idle', pending: 0 })
})

const start = (engine: SyncEngine) => {
  stop = startSync({ engine, window, document, isOnline: () => online })
}

describe('startSync triggers (AC16, AC17, AC29)', () => {
  it('a guest never syncs', () => {
    const engine = fakeEngine()
    start(engine)
    window.dispatchEvent(new Event('online'))
    outbox.listener?.()
    expect(engine.sync).not.toHaveBeenCalled()
  })

  it('syncs on start, when back online and when the app is visible again', async () => {
    await signInLinked()
    const engine = fakeEngine()
    start(engine)
    await vi.waitFor(() => expect(engine.sync).toHaveBeenCalledTimes(1))
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(engine.sync).toHaveBeenCalledTimes(2))
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => expect(engine.sync).toHaveBeenCalledTimes(3)) // jsdom is always "visible"
    expect(engine.syncAfterSignIn).not.toHaveBeenCalled()
  })

  it('signed in but never linked (a failed first download, then a reload): finishes the first sync', async () => {
    signIn()
    const engine = fakeEngine()
    start(engine)
    await vi.waitFor(() => expect(engine.syncAfterSignIn).toHaveBeenCalledWith('u1'))
    expect(engine.sync).not.toHaveBeenCalled()
  })

  it('syncs once, 2 s after the last of several local changes', async () => {
    await signInLinked()
    const engine = fakeEngine()
    start(engine)
    await vi.waitFor(() => expect(engine.sync).toHaveBeenCalledTimes(1))
    engine.sync.mockClear()
    // The async advance also runs fake-indexeddb's own timers, so the IndexedDB read in run() completes.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    outbox.listener?.()
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 500)
    outbox.listener?.()
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1)
    expect(engine.sync).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await vi.waitFor(async () => {
      await vi.advanceTimersByTimeAsync(10)
      expect(engine.sync).toHaveBeenCalledTimes(1)
    })
    expect(engine.refreshPending).toHaveBeenCalledTimes(3) // start + 2 changes
  })

  it('offline: shows offline and does not try', () => {
    signIn()
    online = false
    const engine = fakeEngine()
    start(engine)
    expect(engine.sync).not.toHaveBeenCalled()
    expect(getSyncStatus().state).toBe('offline')
  })
})

describe('prepareSync (AC24, AC25)', () => {
  it("clears an account's data when its session is gone", async () => {
    await untrackedDb.syncState.put({ key: 'state', userId: 'u1', cursors: {} })
    await untrackedDb.userChainLevels.put({ chain: 'push', level: 3, updatedAt: 't' })
    await prepareSync()
    expect((await getSyncState()).userId).toBeNull()
    expect(await untrackedDb.userChainLevels.count()).toBe(0)
  })

  it('keeps the data while the session is stored, and leaves guest data alone', async () => {
    await untrackedDb.userChainLevels.put({ chain: 'push', level: 3, updatedAt: 't' })
    await prepareSync() // guest
    expect(await untrackedDb.userChainLevels.count()).toBe(1)
    signIn()
    await untrackedDb.syncState.put({ key: 'state', userId: 'u1', cursors: {} })
    await prepareSync()
    expect(await untrackedDb.userChainLevels.count()).toBe(1)
  })
})
