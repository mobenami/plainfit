import { afterEach, describe, expect, it } from 'vitest'
import { PlainFitDb } from './db'
import { getSoundOn, setSoundOn } from './settingsRepository'

const opened: PlainFitDb[] = []
function freshDb(name = `test-${crypto.randomUUID()}`) {
  const database = new PlainFitDb(name)
  opened.push(database)
  return database
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((d) => d.delete()))
})

describe('settingsRepository (spec AC20)', () => {
  it('has sound on by default', async () => {
    expect(await getSoundOn(freshDb())).toBe(true)
  })

  it('keeps sound off across a reopened database', async () => {
    const database = freshDb()
    await setSoundOn(false, database)
    expect(await getSoundOn(freshDb(database.name))).toBe(false)
    await setSoundOn(true, database)
    expect(await getSoundOn(database)).toBe(true)
  })
})
