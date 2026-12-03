import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Timer } from './Timer'

describe('Timer', () => {
  it('is a named timer showing seconds with the unit', () => {
    render(<Timer label="Time left" seconds={60} />)
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('60 s')
  })
})
