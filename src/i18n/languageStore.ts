// The language on screen. A plain store, so loaders (outside React) and screens
// (through useSyncExternalStore in src/hooks/useLanguage.ts) read the same value.

import { directionOf, type Language } from './language'

let current: Language = 'en'
const listeners = new Set<() => void>()

export function getLanguage(): Language {
  return current
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Shows `language` at once: sets <html lang dir> (AC17) and notifies subscribers if it changed. */
export function setDisplayedLanguage(language: Language): void {
  const root = document.documentElement
  root.lang = language
  root.dir = directionOf(language)
  if (language === current) return
  current = language
  for (const listener of listeners) listener()
}
