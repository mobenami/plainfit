import { useEffect } from 'react'
import type { createBrowserRouter } from 'react-router'
import { revalidateWhenIdle, type IdleRouter } from './revalidateWhenIdle'
import { applyAccountLanguage } from '../i18n/initLanguage'
import { onSyncEvent } from '../sync/syncStatus'

type Router = IdleRouter & Pick<ReturnType<typeof createBrowserRouter>, 'navigate'>

/** Sync events reach the open screen (auth spec AC16, AC24). */
export function useSyncEvents(router: Router): void {
  useEffect(
    () =>
      onSyncEvent((event) => {
        // A pull changed local data: show a synced language choice (unless a
        // workout is active; Hebrew language support spec AC22, AC24), then
        // reload the open screen's data. A switch of the language on screen already reloads it
        // (useLanguageWiring), so it isn't reloaded twice. A first sign-in
        // emits this from inside the account loader, so the reload waits for
        // that navigation to finish.
        if (event === 'changed')
          void applyAccountLanguage().then((switched) => {
            if (!switched) revalidateWhenIdle(router)
          })
        // The account ended elsewhere and this device was cleared.
        else void router.navigate('/onboarding')
      }),
    [router],
  )
}
