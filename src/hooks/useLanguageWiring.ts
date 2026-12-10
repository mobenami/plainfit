import { useEffect } from 'react'
import type { createBrowserRouter } from 'react-router'
import { applyAccountLanguage } from '../i18n/initLanguage'
import { subscribeLanguage } from '../i18n/languageStore'

type Router = Pick<ReturnType<typeof createBrowserRouter>, 'revalidate' | 'subscribe' | 'state'>

/**
 * The language reaches the router (Hebrew language support plan):
 * - a language change reloads the open screen's data, whose loaders build
 *   names and labels in the language on screen (AC6, AC11);
 * - after each completed navigation, a choice held during a workout or synced
 *   meanwhile is shown, so ending a workout applies it (AC24). Only completed
 *   navigations, so it never queues behind the player's writes.
 */
export function useLanguageWiring(router: Router): void {
  useEffect(() => subscribeLanguage(() => void router.revalidate()), [router])
  useEffect(() => {
    let lastKey = router.state.location.key
    return router.subscribe((state) => {
      if (state.navigation.state !== 'idle' || state.location.key === lastKey) return
      lastKey = state.location.key
      void applyAccountLanguage()
    })
  }, [router])
}
