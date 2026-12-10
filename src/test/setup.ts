import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { db, untrackedDb } from '../data/db'
import { setDisplayedLanguage } from '../i18n/languageStore'

afterEach(async () => {
  cleanup()
  // The language on screen is module state: every test starts in English
  // (Hebrew language support plan).
  setDisplayedLanguage('en')
  // Each test starts from an empty local database. Both connections close
  // first, so the delete isn't blocked.
  untrackedDb.close()
  await db.delete()
  await db.open()
  await untrackedDb.open()
})
