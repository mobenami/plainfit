import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Switch } from './Switch'

describe('Switch', () => {
  it('is a named switch that reports the opposite value on tap', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<Switch label="Sound" checked onChange={onChange} />)
    const control = screen.getByRole('switch', { name: 'Sound' })
    expect(control).toHaveAttribute('aria-checked', 'true')
    await userEvent.setup().click(control)
    expect(onChange).toHaveBeenCalledWith(false)
    rerender(<Switch label="Sound" checked={false} onChange={onChange} />)
    expect(control).toHaveAttribute('aria-checked', 'false')
  })
})
