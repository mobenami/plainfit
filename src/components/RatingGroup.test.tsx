import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RatingGroup } from './RatingGroup'
import { setDisplayedLanguage } from '../i18n/languageStore'

describe('RatingGroup', () => {
  it('presses exactly the current value and reports a change', async () => {
    const onChange = vi.fn()
    render(<RatingGroup label="How did Plank feel?" value="good" onChange={onChange} />)
    expect(screen.getByRole('group', { name: 'How did Plank feel?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Easy' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Good' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'false')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Hard' }))
    expect(onChange).toHaveBeenCalledWith('hard')
  })
})

describe('RatingGroup in Hebrew (Hebrew language support spec AC9)', () => {
  it('labels the options in Hebrew', () => {
    setDisplayedLanguage('he')
    render(<RatingGroup label="איך הרגיש?" value="good" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'קל' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'טוב' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'קשה' })).toBeInTheDocument()
  })
})
