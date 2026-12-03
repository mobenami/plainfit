import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { db } from '../data/db'

afterEach(async () => {
  cleanup()
  // Each test starts from an empty local database.
  await db.delete()
  await db.open()
})
