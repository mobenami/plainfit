import { afterEach, describe, expect, it, vi } from 'vitest'
import { db, LANGUAGE_ROW_KEY, untrackedDb } from '../data/db'
import * as repository from '../data/languageRepository'
import { applyAccountLanguage, chooseLanguage, initLanguage } from './initLanguage'
import { getLanguage } from './languageStore'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('initLanguage (Hebrew language support spec AC1-AC4)', () => {
  it('follows the browser with nothing stored, and stores nothing', async () => {
    await initLanguage(['he-IL'])
    expect(getLanguage()).toBe('he')
    expect(document.documentElement.dir).toBe('rtl')
    expect(await repository.getDeviceLanguage()).toBeNull()
  })

  it('prefers the stored language over the browser (AC3)', async () => {
    await repository.saveLanguage('en')
    await initLanguage(['he-IL'])
    expect(getLanguage()).toBe('en')
  })

  it('falls back to the browser when the database can\'t be read', async () => {
    vi.spyOn(repository, 'getDeviceLanguage').mockRejectedValue(new Error('IndexedDB unavailable'))
    await initLanguage(['he'])
    expect(getLanguage()).toBe('he')
  })

  it('shows a choice synced while the app was closed', async () => {
    await repository.saveLanguage('en')
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'he' })
    await initLanguage(['en-US'])
    expect(getLanguage()).toBe('he')
  })

  it('shows a pulled choice on a device that never chose itself (AC23)', async () => {
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'he' })
    await initLanguage(['en-US'])
    expect(getLanguage()).toBe('he')
    expect(await repository.getDeviceLanguage()).toBe('he')
  })
})

describe('chooseLanguage (AC6, AC27)', () => {
  it('switches the screen and saves the choice', async () => {
    expect(await chooseLanguage('he')).toBe('saved')
    expect(getLanguage()).toBe('he')
    expect(await repository.getDeviceLanguage()).toBe('he')
  })

  it('switches before the save finishes', async () => {
    const pending = chooseLanguage('he')
    expect(getLanguage()).toBe('he')
    await pending
  })

  it('keeps the new language for the session when saving fails, and stores nothing', async () => {
    vi.spyOn(repository, 'saveLanguage').mockRejectedValue(new Error('QuotaExceededError'))
    expect(await chooseLanguage('he')).toBe('save-failed')
    expect(getLanguage()).toBe('he')
    expect(await repository.getDeviceLanguage()).toBeNull()
    // A later adoption check doesn't switch back: nothing differs on the device.
    vi.restoreAllMocks()
    await applyAccountLanguage()
    expect(getLanguage()).toBe('he')
  })
})

describe('applyAccountLanguage (AC22, AC24)', () => {
  it('shows a synced choice', async () => {
    await repository.saveLanguage('en')
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'he' })
    expect(await applyAccountLanguage()).toBe(true)
    expect(getLanguage()).toBe('he')
  })

  it('keeps the language on screen when the device data cannot be read', async () => {
    vi.spyOn(repository, 'adoptAccountLanguage').mockRejectedValue(new Error('IndexedDB unavailable'))
    expect(await applyAccountLanguage()).toBe(false)
    expect(getLanguage()).toBe('en')
  })

  it('reports no switch when the adopted choice is the one already on screen', async () => {
    // A device that never chose, showing English, adopts a synced English choice.
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'en' })
    expect(await applyAccountLanguage()).toBe(false)
    expect(await repository.getDeviceLanguage()).toBe('en')
    expect(getLanguage()).toBe('en')
  })

  it('leaves the device alone when there is nothing to adopt', async () => {
    expect(await applyAccountLanguage()).toBe(false)
    expect(await db.settings.get('language')).toBeUndefined()
  })
})
