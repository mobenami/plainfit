import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '../test/renderRoute'

describe('OnboardingIntroScreen (spec AC5)', () => {
  it('shows the intro and starts the placement test', async () => {
    const { user, router } = renderRoute('/onboarding')
    expect(await screen.findByRole('heading', { level: 1, name: 'PlainFit' })).toBeInTheDocument()
    expect(screen.getByText('Bodyweight workouts at home.')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Three quick tests set your program and where you start: push-ups, squats in 60 seconds and a plank hold.',
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start placement test' }))
    expect(await screen.findByRole('heading', { name: 'Push-ups' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/onboarding/push-ups')
  })
})
