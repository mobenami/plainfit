import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { completePushUps, renderRoute, seedProgram } from '../test/renderRoute'

describe('PushUpsScreen (spec AC9–AC11)', () => {
  it('shows the instruction, the push-up cue and a stepper at 0', async () => {
    renderRoute('/onboarding/push-ups')
    expect(await screen.findByRole('heading', { level: 1, name: 'Push-ups' })).toBeInTheDocument()
    expect(
      screen.getByText(
        "Do as many full push-ups as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Body rigid, chest to fist height from floor, full lockout.')).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Push-ups done' })).toHaveValue(0)
  })

  it('goes to squats on Next and keeps the value when coming back', async () => {
    const { user, router } = renderRoute('/onboarding/push-ups')
    await completePushUps(user, 12)
    expect(router.state.location.pathname).toBe('/onboarding/squats')
    await user.click(screen.getByRole('link', { name: 'Back' }))
    expect(await screen.findByRole('spinbutton', { name: 'Push-ups done' })).toHaveValue(12)
  })

  it('goes back to the intro', async () => {
    const { user, router } = renderRoute('/onboarding/push-ups')
    await user.click(await screen.findByRole('link', { name: 'Back' }))
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(router.state.location.pathname).toBe('/onboarding')
  })
})

describe('PushUpsScreen: demo (exercise illustrations AC17a, AC17b)', () => {
  it('shows the push-up demo after the cue, with the stepper', async () => {
    renderRoute('/onboarding/push-ups')
    const image = await screen.findByRole('img', { name: 'How to do Push-up' })
    const cue = screen.getByText('Body rigid, chest to fist height from floor, full lockout.')
    expect(cue.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('spinbutton', { name: 'Push-ups done' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pause demo' })).toBeInTheDocument()
  })

  it('shows the same demo in the retest', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 15, plankSec: 25 })
    renderRoute('/retest/push-ups')
    expect(await screen.findByRole('img', { name: 'How to do Push-up' })).toBeInTheDocument()
  })
})
