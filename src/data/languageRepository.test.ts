import { afterEach, describe, expect, it } from 'vitest'
import { LANGUAGE_ROW_KEY, PlainFitDb, type WorkoutSessionRow } from './db'
import { adoptAccountLanguage, getDeviceLanguage, saveLanguage } from './languageRepository'

const opened: PlainFitDb[] = []
function freshDb(name = `test-${crypto.randomUUID()}`) {
  const database = new PlainFitDb(name)
  opened.push(database)
  return database
}
afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.delete()))
})

const session = (status: 'active' | 'ended'): WorkoutSessionRow => ({
  id: crypto.randomUUID(),
  programSlug: 'beginner_3x',
  dayCode: 'A',
  status,
  startedAt: '2026-12-10T09:00:00.000Z',
  endedAt: status === 'ended' ? '2026-12-10T09:30:00.000Z' : null,
  plan: [],
  skipped: [],
  levelChanges: [],
})

/** A choice that sync brought in: written untracked, as applyRemote does. */
async function pulled(name: string, language: 'en' | 'he') {
  const untracked = new PlainFitDb(name, { tracked: false })
  opened.push(untracked)
  await untracked.userLanguage.put({ key: LANGUAGE_ROW_KEY, language })
}

describe('saveLanguage (Hebrew language support spec AC3, AC7, AC21, AC22)', () => {
  it('stores the device language and the synced choice, and a new connection reads them back', async () => {
    const name = `test-${crypto.randomUUID()}`
    await saveLanguage('he', freshDb(name))
    const reopened = freshDb(name)
    expect(await getDeviceLanguage(reopened)).toBe('he')
    expect(await reopened.userLanguage.get(LANGUAGE_ROW_KEY)).toEqual({ key: LANGUAGE_ROW_KEY, language: 'he' })
  })

  it('queues the choice for sync, but not the device setting', async () => {
    const database = freshDb()
    await saveLanguage('he', database)
    const outbox = await database.syncOutbox.toArray()
    expect(outbox.map((e) => [e.table, e.key])).toEqual([['userLanguage', LANGUAGE_ROW_KEY]])
  })

  it('stores nothing and throws when the write fails (AC27)', async () => {
    const database = freshDb()
    await saveLanguage('en', database)
    database.close()
    await expect(saveLanguage('he', database)).rejects.toThrow()
    const reopened = freshDb(database.name)
    expect(await getDeviceLanguage(reopened)).toBe('en')
    expect((await reopened.userLanguage.get(LANGUAGE_ROW_KEY))?.language).toBe('en')
  })
})

describe('getDeviceLanguage (AC4)', () => {
  it('is null until a language is stored', async () => {
    expect(await getDeviceLanguage(freshDb())).toBeNull()
  })
})

describe('adoptAccountLanguage (AC22, AC24, AC26, AC27)', () => {
  it('adopts a synced choice that differs from the device language', async () => {
    const database = freshDb()
    await saveLanguage('en', database)
    await pulled(database.name, 'he')
    expect(await adoptAccountLanguage(database)).toBe('he')
    expect(await getDeviceLanguage(database)).toBe('he')
  })

  it('changes nothing without a synced choice (the device keeps its language)', async () => {
    const database = freshDb()
    await database.settings.put({ key: 'language', value: 'he' })
    expect(await adoptAccountLanguage(database)).toBeNull()
    expect(await getDeviceLanguage(database)).toBe('he')
  })

  it('changes nothing when the choice matches the device: after a failed save the session language stays', async () => {
    const database = freshDb()
    await saveLanguage('en', database)
    expect(await adoptAccountLanguage(database)).toBeNull()
  })

  it('holds a choice while a workout is active, and adopts it once the workout ends (AC24)', async () => {
    const database = freshDb()
    await saveLanguage('en', database)
    const workout = session('active')
    await database.workoutSessions.put(workout)
    await pulled(database.name, 'he')
    expect(await adoptAccountLanguage(database)).toBeNull()
    expect(await getDeviceLanguage(database)).toBe('en')
    await database.workoutSessions.put({ ...workout, status: 'ended', endedAt: '2026-12-10T09:30:00.000Z' })
    expect(await adoptAccountLanguage(database)).toBe('he')
    expect(await getDeviceLanguage(database)).toBe('he')
  })

  it('adopts with only ended workouts', async () => {
    const database = freshDb()
    await database.workoutSessions.put(session('ended'))
    await pulled(database.name, 'he')
    expect(await adoptAccountLanguage(database)).toBe('he')
  })

  it('queues nothing for sync', async () => {
    const database = freshDb()
    await pulled(database.name, 'he')
    await adoptAccountLanguage(database)
    expect(await database.syncOutbox.count()).toBe(0)
  })
})
