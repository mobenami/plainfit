import type { createBrowserRouter } from 'react-router'

export type IdleRouter = Pick<ReturnType<typeof createBrowserRouter>, 'revalidate' | 'subscribe' | 'state'>

/**
 * Reloads the open route's data, but never in the middle of a navigation: a
 * revalidation started then replaces it, so a loader's redirect (the sign-in
 * return's move to home) would be lost. A pending navigation is waited for,
 * then the route it lands on is reloaded. The first load counts as a
 * navigation too: the sign-in return is a page load, and while its loaders
 * run the router isn't initialized yet, although its navigation reads idle.
 * A fetcher's action counts too (confirming an email link, ending a workout):
 * its redirect is dropped if a revalidation starts while it runs.
 */
export function revalidateWhenIdle(router: IdleRouter): void {
  const idle = (state: IdleRouter['state']) =>
    state.initialized &&
    state.navigation.state === 'idle' &&
    [...state.fetchers.values()].every((fetcher) => fetcher.state === 'idle')
  if (idle(router.state)) {
    void router.revalidate()
    return
  }
  const stop = router.subscribe((state) => {
    if (!idle(state)) return
    stop()
    void router.revalidate()
  })
}
