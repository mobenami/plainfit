import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AUTH_STORAGE_KEY } from '../sync/client'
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

describe('OnboardingIntroScreen sign-in link (auth spec AC2)', () => {
  afterEach(() => localStorage.clear())

  it('offers sign-in to a guest', async () => {
    const { user, router } = renderRoute('/onboarding')
    const link = await screen.findByRole('link', { name: 'Already have an account? Sign in' })
    expect(screen.getByRole('button', { name: 'Start placement test' })).toBeInTheDocument()
    await user.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/account'))
  })

  it('hides it when signed in', async () => {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: { id: 'u1', email: 'a@example.test' } }))
    renderRoute('/onboarding')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(screen.queryByRole('link', { name: 'Already have an account? Sign in' })).not.toBeInTheDocument()
  })
})
