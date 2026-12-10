import { describe, expect, it, vi } from 'vitest'
import { getLanguage, setDisplayedLanguage, subscribeLanguage } from './languageStore'

describe('languageStore (Hebrew language support spec AC6, AC17)', () => {
  it('sets <html lang dir> and the current language', () => {
    setDisplayedLanguage('he')
    expect(getLanguage()).toBe('he')
    expect(document.documentElement.lang).toBe('he')
    expect(document.documentElement.dir).toBe('rtl')
    setDisplayedLanguage('en')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('notifies subscribers once per change, not when the language stays the same', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeLanguage(listener)
    setDisplayedLanguage('he')
    setDisplayedLanguage('he')
    expect(listener).toHaveBeenCalledTimes(1)
    setDisplayedLanguage('en')
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
    setDisplayedLanguage('he')
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
