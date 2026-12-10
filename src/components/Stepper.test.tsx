import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Stepper } from './Stepper'
import { setDisplayedLanguage } from '../i18n/languageStore'

function Harness({ initial = 0 }: { initial?: number }) {
  const [value, setValue] = useState(initial)
  return <Stepper label="Push-ups done" value={value} onChange={setValue} />
}

const input = () => screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Push-ups done' })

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

  it('drops decimals', async () => {
    const user = userEvent.setup()
    render(<Harness initial={5} />)
    await user.clear(input())
    await user.type(input(), '7.9')
    expect(input()).toHaveValue(7)
  })

  it('lets backspace empty the field while editing, and shows 0 again on blur', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(input())
    await user.keyboard('{Backspace}')
    expect(input()).toHaveDisplayValue('')
    await user.type(input(), '8')
    expect(input()).toHaveValue(8)
    await user.clear(input())
    expect(input()).toHaveDisplayValue('')
    await user.tab()
    expect(input()).toHaveValue(0)
  })

  it('counts an empty field as 0 for the value it reports', async () => {
    const user = userEvent.setup()
    const reported: number[] = []
    function Spy() {
      const [value, setValue] = useState(12)
      return (
        <Stepper
          label="Push-ups done"
          value={value}
          onChange={(v) => {
            reported.push(v)
            setValue(v)
          }}
        />
      )
    }
    render(<Spy />)
    await user.clear(input())
    expect(reported.at(-1)).toBe(0)
  })

  it('selects the number on focus, so typing replaces it', async () => {
    const select = vi.spyOn(HTMLInputElement.prototype, 'select')
    const user = userEvent.setup()
    render(<Harness initial={12} />)
    await user.click(input())
    expect(select).toHaveBeenCalled()
  })

  it('leaves editing when a step button is used', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(input())
    await user.keyboard('{Backspace}')
    await user.click(screen.getByRole('button', { name: 'Increase' }))
    expect(input()).toHaveValue(1)
  })

  it('shows a value the parent sets while the field is being edited', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(<Stepper label="Push-ups done" value={5} onChange={onChange} />)
    await user.clear(input())
    expect(onChange).toHaveBeenLastCalledWith(0)
    rerender(<Stepper label="Push-ups done" value={0} onChange={onChange} />)
    expect(input()).toHaveDisplayValue('')
    // The parent resets the value while the field is still focused.
    rerender(<Stepper label="Push-ups done" value={30} onChange={onChange} />)
    expect(input()).toHaveFocus()
    expect(input()).toHaveValue(30)
  })

  it('ignores a half-typed number instead of reporting 0', () => {
    const reported: number[] = []
    render(<Stepper label="Push-ups done" value={4} onChange={(v) => reported.push(v)} />)
    // jsdom has no badInput support, so mark the field as holding unparseable text.
    Object.defineProperty(input().validity, 'badInput', { configurable: true, value: true })
    fireEvent.change(input(), { target: { value: '' } })
    expect(reported).toEqual([])
  })

  it('does not cancel a mouseup after keyboard focus', async () => {
    const user = userEvent.setup()
    render(<Harness initial={3} />)
    await user.tab()
    await user.tab()
    expect(input()).toHaveFocus()
    // fireEvent returns false when the handler called preventDefault.
    expect(fireEvent.mouseUp(input())).toBe(true)
  })

  it('cancels only the mouseup of the tap that focused the field', () => {
    render(<Harness initial={3} />)
    fireEvent.pointerDown(input())
    input().focus()
    expect(fireEvent.mouseUp(input())).toBe(false)
    expect(fireEvent.mouseUp(input())).toBe(true)
  })
})

describe('Stepper in Hebrew (Hebrew language support spec AC9)', () => {
  it('names its buttons in Hebrew', () => {
    setDisplayedLanguage('he')
    render(<Stepper label="חזרות שביצעת" value={3} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'הפחת' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'הוסף' })).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'חזרות שביצעת' })).toHaveValue(3)
  })
})
