import { useEffect } from 'react'
import type { createBrowserRouter } from 'react-router'
import { applyAccountLanguage } from '../i18n/initLanguage'
import { onSyncEvent } from '../sync/syncStatus'

type Router = Pick<ReturnType<typeof createBrowserRouter>, 'revalidate' | 'navigate'>

/** Sync events reach the open screen (auth spec AC16, AC24). */
export function useSyncEvents(router: Router): void {
  useEffect(
    () =>
      onSyncEvent((event) => {
        // A pull changed local data: show a synced language choice (unless a
        // workout is active; Hebrew language support spec AC22, AC24), then
        // reload the open screen's data.
        if (event === 'changed') void applyAccountLanguage().then(() => router.revalidate())
        // The account ended elsewhere and this device was cleared.
        else void router.navigate('/onboarding')
      }),
    [router],
  )
}
