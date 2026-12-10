import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Timer } from './Timer'
import { setDisplayedLanguage } from '../i18n/languageStore'

describe('Timer', () => {
  it('is a named timer showing seconds with the unit', () => {
    render(<Timer label="Time left" seconds={60} />)
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('60 s')
  })
})

describe('Timer in Hebrew (Hebrew language support spec AC12)', () => {
  it('shows seconds with the Hebrew unit', () => {
    setDisplayedLanguage('he')
    render(<Timer label="זמן שנותר" seconds={30} />)
    expect(screen.getByRole('timer', { name: 'זמן שנותר' })).toHaveTextContent('30 שנ׳')
  })
})
