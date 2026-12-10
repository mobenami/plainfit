// The language on screen for React: re-renders at once when it changes
// (Hebrew language support spec AC6).

import { useSyncExternalStore } from 'react'
import type { Catalog } from '../data/catalog'
import type { TextFormats } from '../domain/textFormats'
import { catalogFor } from '../i18n/catalog'
import { formatsFor } from '../i18n/formats'
import type { Language } from '../i18n/language'
import { getLanguage, subscribeLanguage } from '../i18n/languageStore'
import { messagesFor, type Messages } from '../i18n/messages'

export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage)
}

/** Every UI string in the screen's language. */
export function useT(): Messages {
  return messagesFor(useLanguage())
}

/** The catalog with names and cues in the screen's language (AC10). */
export function useCatalog(): Catalog {
  return catalogFor(useLanguage())
}

/** Units, day labels and dates in the screen's language (AC12, AC13). */
export function useFormats(): TextFormats {
  return formatsFor(useLanguage())
}
