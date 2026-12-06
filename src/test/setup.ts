import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { db, untrackedDb } from '../data/db'

afterEach(async () => {
  cleanup()
  // Each test starts from an empty local database. Both connections close
  // first, so the delete isn't blocked.
  untrackedDb.close()
  await db.delete()
  await db.open()
  await untrackedDb.open()
})
