import { useEffect } from 'react'
import type { createBrowserRouter } from 'react-router'
import { onSyncEvent } from '../sync/syncStatus'

type Router = Pick<ReturnType<typeof createBrowserRouter>, 'revalidate' | 'navigate'>

/** Sync events reach the open screen (auth spec AC16, AC24). */
export function useSyncEvents(router: Router): void {
  useEffect(
    () =>
      onSyncEvent((event) => {
        // A pull changed local data: reload the open screen's data.
        if (event === 'changed') void router.revalidate()
        // The account ended elsewhere and this device was cleared.
        else void router.navigate('/onboarding')
      }),
    [router],
  )
}
