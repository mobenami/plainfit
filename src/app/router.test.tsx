import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { db } from '../data/db'
import { routes } from './router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSavedProgram } from '../data/onboardingRepository'
import {
  completePushUps,
  completeSquats,
  renderRoute,
  seedProgram,
  setStepper,
  timePlank,
  useTimerClock,
} from '../test/renderRoute'

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))
vi.mock('../data/onboardingRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/onboardingRepository')>()
  return { ...actual, getSavedProgram: vi.fn(actual.getSavedProgram) }
})

afterEach(() => {
  vi.useRealTimers()
})

const path = (router: { state: { location: { pathname: string } } }) => router.state.location.pathname

describe('routing without a saved program', () => {
  it('redirects / to the intro on a fresh install (spec AC4)', async () => {
    const { router } = renderRoute('/')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(router)).toBe('/onboarding')
  })

  it.each(['/onboarding/squats', '/onboarding/plank', '/onboarding/result'])(
    'redirects %s to the intro without earlier answers (spec AC6, AC8)',
    async (start) => {
      const { router } = renderRoute(start)
      await screen.findByRole('button', { name: 'Start placement test' })
      expect(path(router)).toBe('/onboarding')
    },
  )

  it.each(['/history', `/history/${crypto.randomUUID()}`])(
    'redirects %s to onboarding without a program (history spec AC20)',
    async (start) => {
      const { router } = renderRoute(start)
      await screen.findByRole('button', { name: 'Start placement test' })
      expect(path(router)).toBe('/onboarding')
    },
  )

  it('shows the push-ups step at 0 on a direct open (spec AC8)', async () => {
    const { router } = renderRoute('/onboarding/push-ups')
    expect(await screen.findByRole('spinbutton', { name: 'Push-ups done' })).toHaveValue(0)
    expect(path(router)).toBe('/onboarding/push-ups')
  })
})

describe('routing with a saved program', () => {
  it.each(['/onboarding', '/onboarding/push-ups', '/onboarding/squats', '/onboarding/plank'])(
    'redirects %s to home (spec AC7)',
    async (start) => {
      await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
      const { router } = renderRoute(start)
      await screen.findByText('Next workout: Workout A: Push, legs and hips')
      expect(path(router)).toBe('/')
    },
  )

  it('shows the saved result again on /onboarding/result (spec AC29)', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
    renderRoute('/onboarding/result')
    expect(await screen.findByText('Push-ups: 3')).toBeInTheDocument()
  })
})

describe('full onboarding', () => {
  it('takes a new user from / through the test to home, saved locally (spec AC20, AC23, AC30, AC31)', async () => {
    useTimerClock()
    const { user, router } = renderRoute('/')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(await getSavedProgram()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Start placement test' }))
    await completePushUps(user, 10)
    await completeSquats(user, 30)
    await timePlank(user, 59)
    await setStepper(user, 'Seconds held', 60)
    // Nothing is saved before "See my program" (spec AC8).
    expect(await getSavedProgram()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(await screen.findByRole('heading', { name: 'Intermediate Full Body' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Go to home' }))
    expect(await screen.findByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(path(router)).toBe('/')

    const saved = await getSavedProgram()
    expect(saved?.program.slug).toBe('intermediate_3x')
    expect(saved?.placementResult).toEqual({ pushUpsMax: 10, squats60s: 30, plankSec: 60 })
  })

  it('opens home, not onboarding, in a fresh app instance after onboarding (spec AC31)', async () => {
    await seedProgram({ pushUpsMax: 10, squats60s: 30, plankSec: 60 })
    // A new router at / stands in for a reload or relaunch.
    const fresh = createMemoryRouter(routes, { initialEntries: ['/'] })
    render(<RouterProvider router={fresh} />)
    expect(await screen.findByText('Intermediate Full Body')).toBeInTheDocument()
    expect(path(fresh)).toBe('/')
  })
})

describe('plank action', () => {
  it('rejects an invalid form and saves nothing', async () => {
    const { router } = renderRoute('/onboarding/push-ups')
    await screen.findByRole('heading', { name: 'Push-ups' })
    const formData = new FormData()
    formData.set('pushUps', '3')
    formData.set('squats', '1000')
    formData.set('plankSec', '40')
    await act(() => router.navigate('/onboarding/plank', { formMethod: 'post', formData }))
    expect(await db.placementResults.count()).toBe(0)
    expect(await db.userPrograms.count()).toBe(0)
    expect(path(router)).not.toBe('/onboarding/result')
  })
})

describe('load errors', () => {
  it('shows the load error without raw details when local data cannot be read', async () => {
    vi.mocked(getSavedProgram).mockRejectedValueOnce(new Error('InvalidStateError: db closed'))
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load your data on this device. Reload to try again.",
    )
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByText(/InvalidStateError/)).not.toBeInTheDocument()
  })

  it.each(['/workout', '/workout/summary', '/history', `/history/${crypto.randomUUID()}`])(
    'shows the load error on %s (workout and history spec UI contracts)',
    async (start) => {
      vi.mocked(getSavedProgram).mockRejectedValueOnce(new Error('InvalidStateError: db closed'))
      renderRoute(start)
      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Couldn't load your data on this device. Reload to try again.",
      )
      expect(screen.queryByText(/InvalidStateError/)).not.toBeInTheDocument()
    },
  )
})
