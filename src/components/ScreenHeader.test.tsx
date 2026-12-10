import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { setDisplayedLanguage } from '../i18n/languageStore'
import { ScreenHeader } from './ScreenHeader'

const renderHeader = () =>
  render(
    <MemoryRouter>
      <ScreenHeader title="History" backTo="/" />
    </MemoryRouter>,
  )

describe('ScreenHeader (Hebrew language support spec AC9, AC18)', () => {
  it('shows "Back" with a left arrow in English', () => {
    renderHeader()
    const back = screen.getByRole('link', { name: 'Back' })
    expect(back).toHaveAttribute('href', '/')
    expect(back.querySelector('[aria-hidden="true"]')).toHaveTextContent('←')
  })

  it('shows "חזרה" with a right arrow in Hebrew, pointing back against the reading direction', () => {
    setDisplayedLanguage('he')
    renderHeader()
    const back = screen.getByRole('link', { name: 'חזרה' })
    expect(back.querySelector('[aria-hidden="true"]')).toHaveTextContent('→')
  })
})
