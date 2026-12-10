// The language: the device's displayed language (`settings`, kept by sign-out)
// and the user's synced choice (`userLanguage`). Hebrew language support plan,
// "Storage: two records".

import type { Language } from '../i18n/language'
import { isLanguage } from '../i18n/language'
import { db as defaultDb, LANGUAGE_ROW_KEY, type PlainFitDb } from './db'

/** The language this device shows, or null if none was ever stored (AC1-AC4). */
export async function getDeviceLanguage(database: PlainFitDb = defaultDb): Promise<Language | null> {
  const row = await database.settings.get('language')
  return row?.key === 'language' && isLanguage(row.value) ? row.value : null
}

/**
 * AC3, AC21, AC22: the user chose `language`. Both records in one transaction;
 * the `userLanguage` write is queued for sync by the tracking middleware.
 */
export async function saveLanguage(language: Language, database: PlainFitDb = defaultDb): Promise<void> {
  await database.transaction('rw', [database.settings, database.userLanguage], async () => {
    await database.settings.put({ key: 'language', value: language })
    await database.userLanguage.put({ key: LANGUAGE_ROW_KEY, language })
  })
}

async function pendingAdoption(database: PlainFitDb): Promise<Language | null> {
  const choice = await database.userLanguage.get(LANGUAGE_ROW_KEY)
  if (!choice) return null
  if ((await getDeviceLanguage(database)) === choice.language) return null
  // AC24: never switch language during a workout.
  const active = await database.workoutSessions.where('status').equals('active').count()
  return active > 0 ? null : choice.language
}

/**
 * AC22-AC24, AC26: shows a choice that sync brought in. Only when there is a
 * `userLanguage` row, it differs from the device's language, and no workout is
 * active; then the device's language becomes it. Returns the adopted language,
 * or null when nothing changed. Reads first, so the frequent no-op never opens
 * a write transaction (it runs after every navigation).
 */
export async function adoptAccountLanguage(database: PlainFitDb = defaultDb): Promise<Language | null> {
  if ((await pendingAdoption(database)) === null) return null
  return database.transaction(
    'rw',
    [database.userLanguage, database.settings, database.workoutSessions],
    async () => {
      // Checked again inside the write: a workout may have started meanwhile.
      const language = await pendingAdoption(database)
      if (language !== null) await database.settings.put({ key: 'language', value: language })
      return language
    },
  )
}
