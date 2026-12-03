import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Stepper } from './Stepper'

function Harness({ initial = 0 }: { initial?: number }) {
  const [value, setValue] = useState(initial)
  return <Stepper label="Push-ups done" value={value} onChange={setValue} />
}

const input = () => screen.getByRole('spinbutton', { name: 'Push-ups done' })

describe('Stepper (spec AC10)', () => {
  it('starts at the given value and steps by 1', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(input()).toHaveValue(0)
    await user.click(screen.getByRole('button', { name: 'Increase' }))
    await user.click(screen.getByRole('button', { name: 'Increase' }))
    expect(input()).toHaveValue(2)
    await user.click(screen.getByRole('button', { name: 'Decrease' }))
    expect(input()).toHaveValue(1)
  })

  it('does nothing below 0 or above 999', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Decrease' }))
    expect(input()).toHaveValue(0)
    unmount()
    render(<Harness initial={999} />)
    await user.click(screen.getByRole('button', { name: 'Increase' }))
    expect(input()).toHaveValue(999)
  })

  it('accepts a typed value', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.clear(input())
    await user.type(input(), '25')
    expect(input()).toHaveValue(25)
  })

  it('clamps typed values outside 0–999', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.clear(input())
    await user.type(input(), '1500')
    expect(input()).toHaveValue(999)
    // A pasted or autofilled value arrives whole, not key by key.
    fireEvent.change(input(), { target: { value: '-3' } })
    expect(input()).toHaveValue(0)
  })

  it('drops decimals and treats a cleared field as 0', async () => {
    const user = userEvent.setup()
    render(<Harness initial={5} />)
    await user.clear(input())
    expect(input()).toHaveValue(0)
    await user.type(input(), '7.9')
    expect(input()).toHaveValue(7)
  })
})
