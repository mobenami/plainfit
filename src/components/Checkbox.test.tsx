import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox } from './Checkbox'

describe('Checkbox', () => {
  it('is a checkbox named by its label that reports the new value', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<Checkbox label="Push" checked onChange={onChange} />)
    const box = screen.getByRole('checkbox', { name: 'Push' })
    expect(box).toBeChecked()
    await userEvent.setup().click(box)
    expect(onChange).toHaveBeenCalledWith(false)
    rerender(<Checkbox label="Push" checked={false} onChange={onChange} />)
    expect(box).not.toBeChecked()
  })

  it('toggles from a tap on the label text', async () => {
    const onChange = vi.fn()
    render(<Checkbox label="Pull" checked={false} onChange={onChange} />)
    await userEvent.setup().click(screen.getByText('Pull'))
    expect(onChange).toHaveBeenCalledWith(true)
  })

  // Choose individual exercises spec AC1, AC5.
  it('shows a leading thumbnail outside the name, and a disabled box described by its hint', async () => {
    const onChange = vi.fn()
    render(
      <Checkbox label="Pull-up" checked={false} onChange={onChange} leading={<img alt="" src="x.svg" />} disabled hint="Needs a pull-up bar" />,
    )
    const box = screen.getByRole('checkbox', { name: 'Pull-up' })
    expect(box).toBeDisabled()
    expect(box).toHaveAccessibleDescription('Needs a pull-up bar')
    await userEvent.setup().click(screen.getByText('Pull-up'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('has no description without a hint', () => {
    render(<Checkbox label="Superman" checked onChange={vi.fn()} />)
    expect(screen.getByRole('checkbox', { name: 'Superman' })).not.toHaveAccessibleDescription()
  })
})
