import { vi } from 'vitest'
import type { IdleRouter } from '../hooks/revalidateWhenIdle'

type RouterState = IdleRouter['state']
type Listener = (state: RouterState) => void
type NavigationState = 'idle' | 'loading' | 'submitting'

/**
 * A router double for hooks that revalidate, navigate and watch navigations:
 * its state and subscribers, and `emit` to start or complete a navigation.
 */
export function fakeRouter() {
  const listeners = new Set<Listener>()
  let key = 'initial'
  let initialized = true
  let fetchers = new Map<string, { state: NavigationState }>()
  // Safe: the hooks under test read only initialized, fetchers' states, location.key and navigation.state.
  const stateFor = (navigation: NavigationState) =>
    ({ initialized, fetchers, location: { key }, navigation: { state: navigation } }) as unknown as RouterState
  const double = {
    revalidate: vi.fn(async () => {}),
    navigate: vi.fn(async () => {}),
    state: stateFor('idle'),
    subscribe: (listener: Listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
  /**
   * `initialized: false` stands for the first load, whose loaders run before
   * the router is initialized; `fetcher` is the state of one fetcher.
   */
  const emit = (
    navigation: NavigationState,
    nextKey = key,
    options: { initialized?: boolean; fetcher?: NavigationState } = {},
  ) => {
    key = nextKey
    initialized = options.initialized ?? true
    fetchers = new Map(options.fetcher ? [['f1', { state: options.fetcher }]] : [])
    double.state = stateFor(navigation)
    for (const listener of [...listeners]) listener(double.state)
  }
  // Safe: the double has every member the hooks under test read.
  const router = double as unknown as IdleRouter & { navigate: typeof double.navigate }
  return { router, revalidate: double.revalidate, navigate: double.navigate, emit }
}
