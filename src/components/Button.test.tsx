import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'

describe('Button', () => {
  it('runs onClick when not busy', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Next</Button>)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('shows busy and ignores taps, so an action cannot be submitted twice', async () => {
    const onClick = vi.fn()
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" busy onClick={onClick}>
          See my program
        </Button>
      </form>,
    )
    const button = screen.getByRole('button', { name: 'See my program' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    const user = userEvent.setup()
    await user.click(button)
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('renders the danger variant and keeps the busy behavior', async () => {
    const onClick = vi.fn()
    render(
      <Button variant="danger" busy onClick={onClick}>
        End workout
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'End workout' })
    expect(button.className).toMatch(/danger/)
    await userEvent.setup().click(button)
    expect(onClick).not.toHaveBeenCalled()
  })
})
