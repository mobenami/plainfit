// Starting, choosing and adopting the language (Hebrew language support plan,
// "Storage" and "Boot"). Calls the repository, then the store.

import { adoptAccountLanguage, getDeviceLanguage, saveLanguage } from '../data/languageRepository'
import { defaultLanguage, type Language } from './language'
import { setDisplayedLanguage } from './languageStore'

/**
 * Before the first render: the device's stored language, else the browser's
 * (AC1-AC4). If IndexedDB can't open, the browser's, so the shared load-error
 * state is in the right language too (AC9).
 */
export async function initLanguage(preferred: readonly string[] = navigator.languages): Promise<void> {
  let stored: Language | null = null
  try {
    stored = await getDeviceLanguage()
  } catch (error) {
    // IndexedDB can't be opened: fall back to the browser's language. Every
    // route then shows the load-error state (main.tsx renders anyway).
    if (!(error instanceof Error)) throw error
  }
  setDisplayedLanguage(stored ?? defaultLanguage(preferred))
  // A choice synced from another device while this one was closed or mid-workout.
  if (stored !== null) await applyAccountLanguage()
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
 * Returns false if the device's data couldn't be read; the language on screen
 * then stays as it is, and the next trigger tries again.
 */
export async function applyAccountLanguage(): Promise<boolean> {
  try {
    const adopted = await adoptAccountLanguage()
    if (adopted !== null) setDisplayedLanguage(adopted)
    return true
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return false
  }
}
