import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AUTH_STORAGE_KEY } from '../sync/client'
import { renderRoute } from '../test/renderRoute'
import { setDisplayedLanguage } from '../i18n/languageStore'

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

describe('OnboardingIntroScreen in Hebrew (Hebrew language support spec AC5, AC9)', () => {
  it('shows the language button and the intro in Hebrew', async () => {
    setDisplayedLanguage('he')
    renderRoute('/onboarding')
    expect(await screen.findByRole('heading', { level: 1, name: 'PlainFit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument()
    expect(screen.getByText('אימוני משקל גוף בבית.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'התחל מבחן התאמה' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'בחר סוגי תרגילים' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'כבר יש לך חשבון? התחבר' })).toBeInTheDocument()
  })

  it('switches to Hebrew from the first screen, before the test (AC5, AC6)', async () => {
    const { user } = renderRoute('/onboarding')
    await user.click(await screen.findByRole('button', { name: 'עברית' }))
    expect(await screen.findByRole('button', { name: 'התחל מבחן התאמה' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'התחל מבחן התאמה' }))
    expect(await screen.findByRole('heading', { name: 'שכיבות סמיכה' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'חזרה' })).toBeInTheDocument()
  })
})
