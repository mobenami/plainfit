// Device settings: the end-of-timer sound (spec AC20). The language lives in languageRepository.ts.

import { db as defaultDb, type PlainFitDb } from './db'

/** On by default. */
export async function getSoundOn(database: PlainFitDb = defaultDb): Promise<boolean> {
  const row = await database.settings.get('sound')
  return row?.key === 'sound' ? row.value : true
}

export async function setSoundOn(on: boolean, database: PlainFitDb = defaultDb): Promise<void> {
  await database.settings.put({ key: 'sound', value: on })
}
