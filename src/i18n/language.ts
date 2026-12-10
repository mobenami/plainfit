// The two languages the app is written in (Hebrew language support spec).

export type Language = 'en' | 'he'

export const LANGUAGES: readonly Language[] = ['en', 'he']

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'he'
}

/**
 * AC1, AC2: a first run follows the browser's first preferred language:
 * Hebrew for `he`, `he-*` or the legacy `iw`, English for anything else.
 */
export function defaultLanguage(preferred: readonly string[]): Language {
  const first = preferred[0]?.toLowerCase() ?? ''
  const primary = first.split('-')[0]
  return primary === 'he' || primary === 'iw' ? 'he' : 'en'
}

/** AC17: Hebrew is right to left. */
export function directionOf(language: Language): 'ltr' | 'rtl' {
  return language === 'he' ? 'rtl' : 'ltr'
}
