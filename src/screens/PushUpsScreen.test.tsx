import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { completePushUps, renderRoute } from '../test/renderRoute'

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
