// Starting, choosing and adopting the language (Hebrew language support plan,
// "Storage" and "Boot"). Calls the repository, then the store.

import { adoptAccountLanguage, getDeviceLanguage, saveLanguage } from '../data/languageRepository'
import { defaultLanguage, type Language } from './language'
import { getLanguage, setDisplayedLanguage } from './languageStore'

/**
 * Before the first render: the device's stored language, else the browser's
 * (AC1-AC4). If IndexedDB can't open, the browser's, so the shared load-error
 * state is in the right language too (AC9).
 */
export async function initLanguage(preferred: readonly string[] = navigator.languages): Promise<void> {
  let stored: Language | null
  try {
    stored = await getDeviceLanguage()
  } catch (error) {
    // IndexedDB can't be opened: fall back to the browser's language. Every
    // route then shows the load-error state (main.tsx renders anyway).
    if (!(error instanceof Error)) throw error
    setDisplayedLanguage(defaultLanguage(preferred))
    return
  }
  setDisplayedLanguage(stored ?? defaultLanguage(preferred))
  // A choice synced from another device while this one was closed or
  // mid-workout, including on a device that never chose itself (AC23).
  await applyAccountLanguage()
}

/**
 * AC6, AC27: the user tapped the language button. The screen switches first;
 * then the choice is saved. If saving fails, this session keeps the new
 * language and the caller shows the alert; a reload opens the old one.
 */
export async function chooseLanguage(language: Language): Promise<'saved' | 'save-failed'> {
  setDisplayedLanguage(language)
  try {
    await saveLanguage(language)
    return 'saved'
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return 'save-failed'
  }
}

/**
 * AC22-AC24: shows a choice that sync brought in, unless a workout is active.
 * Runs at boot, after a pull changed data and after each completed navigation.
 * Returns true only if the language on screen changed: a choice adopted on
 * the device can be the one already showing (a device that never chose, or a
 * session whose save failed), and then nothing on screen reloads by itself.
 *
 * Best effort: if the device's data can't be read, the language on screen
 * stays as it is and the next trigger tries again. There is no UI state for
 * it: the screen is still usable, and any route reading the database shows
 * the shared load-error state itself.
 */
export async function applyAccountLanguage(): Promise<boolean> {
  let adopted: Language | null
  try {
    adopted = await adoptAccountLanguage()
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return false
  }
  if (adopted === null || adopted === getLanguage()) return false
  setDisplayedLanguage(adopted)
  return true
}
