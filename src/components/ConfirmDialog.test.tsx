import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

function Harness({
  onConfirm = vi.fn(),
  error = null,
  busy = false,
}: {
  onConfirm?: () => void
  error?: string | null
  busy?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open && (
        <ConfirmDialog
          title="End workout?"
          confirmLabel="End workout"
          cancelLabel="Keep going"
          confirmVariant="danger"
          error={error}
          busy={busy}
          onConfirm={onConfirm}
          onCancel={() => setOpen(false)}
        >
          <p>Sets you&apos;ve logged are saved.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

describe('ConfirmDialog', () => {
  it('is a dialog named by its title, with focus on the safe option', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    const dialog = screen.getByRole('dialog', { name: 'End workout?' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveTextContent("Sets you've logged are saved.")
    expect(screen.getByRole('button', { name: 'Keep going' })).toHaveFocus()
  })

  it('closes on the safe option and on Escape, returning focus to the opener', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open' })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Keep going' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('calls onConfirm and shows an error as an alert', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<Harness onConfirm={onConfirm} error="Couldn't save your workout on this device. Try again." />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(screen.getByRole('button', { name: 'End workout' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save your workout")
  })

  it('makes the page behind it inert while open', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(container).toHaveAttribute('inert')
    expect(screen.getByRole('dialog')).not.toHaveAttribute('inert')
    await user.keyboard('{Escape}')
    expect(container).not.toHaveAttribute('inert')
  })

  it('ignores Escape while the confirm action is busy', async () => {
    const user = userEvent.setup()
    render(<Harness busy />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'End workout?' })).toBeInTheDocument()
  })

  it('focuses the screen heading when confirming replaced the opener', async () => {
    function Replacing() {
      const [step, setStep] = useState(1)
      const [open, setOpen] = useState(false)
      return (
        <main>
          <h1>Step {step}</h1>
          <button key={step} type="button" onClick={() => setOpen(true)}>
            Too hard / pain
          </button>
          {open && (
            <ConfirmDialog
              title="Switch to an easier variant?"
              confirmLabel="Switch to easier"
              cancelLabel="Cancel"
              onConfirm={() => {
                setOpen(false)
                setStep(2)
              }}
              onCancel={() => setOpen(false)}
            >
              <p>Next: Incline Push-up.</p>
            </ConfirmDialog>
          )}
        </main>
      )
    }
    const user = userEvent.setup()
    render(<Replacing />)
    await user.click(screen.getByRole('button', { name: 'Too hard / pain' }))
    await user.click(screen.getByRole('button', { name: 'Switch to easier' }))
    expect(screen.getByRole('heading', { name: 'Step 2' })).toHaveFocus()
  })
})
