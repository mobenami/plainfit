import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as repository from '../data/languageRepository'
import { setDisplayedLanguage } from '../i18n/languageStore'
import { LanguageButton } from './LanguageButton'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('LanguageButton (Hebrew language support spec AC5-AC8, AC27, UI contract)', () => {
  it('names the other language in that language, with its lang attribute', () => {
    render(<LanguageButton />)
    const button = screen.getByRole('button', { name: 'עברית' })
    expect(button.querySelector('[lang="he"]')).toHaveTextContent('עברית')
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('reads "English" in Hebrew', () => {
    setDisplayedLanguage('he')
    render(<LanguageButton />)
    expect(screen.getByRole('button', { name: 'English' }).querySelector('[lang="en"]')).not.toBeNull()
  })

  it('one tap switches the app and saves the choice; a second tap switches back', async () => {
    const user = userEvent.setup()
    render(<LanguageButton />)
    await user.click(screen.getByRole('button', { name: 'עברית' }))
    expect(document.documentElement).toHaveAttribute('dir', 'rtl')
    expect(document.documentElement).toHaveAttribute('lang', 'he')
    expect(await repository.getDeviceLanguage()).toBe('he')
    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(document.documentElement).toHaveAttribute('dir', 'ltr')
    expect(await repository.getDeviceLanguage()).toBe('en')
  })

  it('is a button reachable with the keyboard (AC8)', async () => {
    const user = userEvent.setup()
    render(<LanguageButton />)
    await user.tab()
    expect(screen.getByRole('button', { name: 'עברית' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(document.documentElement).toHaveAttribute('lang', 'he')
  })

  it('keeps the new language and shows the alert when saving fails (AC27)', async () => {
    vi.spyOn(repository, 'saveLanguage').mockRejectedValue(new Error('QuotaExceededError'))
    const user = userEvent.setup()
    render(<LanguageButton />)
    await user.click(screen.getByRole('button', { name: 'עברית' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לשמור את השפה במכשיר הזה.')
    expect(document.documentElement).toHaveAttribute('lang', 'he')
  })

  it('renders its children (the screen title) in the same row', () => {
    render(
      <LanguageButton>
        <h1>PlainFit</h1>
      </LanguageButton>,
    )
    expect(screen.getByRole('heading', { name: 'PlainFit' }).parentElement).toContainElement(
      screen.getByRole('button', { name: 'עברית' }),
    )
  })
})
