import { act, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { db } from '../data/db'
import { routes } from './router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSavedProgram } from '../data/onboardingRepository'
import { saveRetest } from '../data/retestRepository'
import { startSession } from '../data/workoutRepository'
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
vi.mock('../data/retestRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/retestRepository')>()
  return { ...actual, saveRetest: vi.fn(actual.saveRetest) }
})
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

  it.each(['/onboarding/test/knee_push_up', '/exercises/test/knee_push_up'])(
    'redirects %s to the intro without earlier answers or a program (choose individual exercises spec AC9)',
    async (start) => {
      const { router } = renderRoute(start)
      await screen.findByRole('button', { name: 'Start placement test' })
      expect(path(router)).toBe('/onboarding')
    },
  )

  it('opens /account without a program (auth spec AC3)', async () => {
    const { router } = renderRoute('/account')
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument()
    expect(path(router)).toBe('/account')
  })

  it('shows the push-ups step at 0 on a direct open (spec AC8)', async () => {
    const { router } = renderRoute('/onboarding/push-ups')
    expect(await screen.findByRole('spinbutton', { name: 'Push-ups done' })).toHaveValue(0)
    expect(path(router)).toBe('/onboarding/push-ups')
  })
})

describe('routing with a saved program', () => {
  it.each(['/onboarding', '/onboarding/push-ups', '/onboarding/squats', '/onboarding/plank', '/onboarding/test/knee_push_up'])(
    'redirects %s to home (spec AC7)',
    async (start) => {
      await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
      const { router } = renderRoute(start)
      await screen.findByText('Next workout: Workout A: Push, legs and hips')
      expect(path(router)).toBe('/')
    },
  )

  it('opens /account with a program (auth spec AC1)', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
    const { router } = renderRoute('/account')
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument()
    expect(path(router)).toBe('/account')
  })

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

// Retest spec. seedProgram onboards P1 on Dec 3; the retest happens two days later.
describe('placement retest routes (retest spec)', () => {
  const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }

  /** The fake clock, moved past onboarding so the retest gets its own timestamp. */
  function useRetestClock() {
    useTimerClock()
    vi.setSystemTime(new Date('2026-12-05T09:00:00.000Z'))
  }

  /** From the intro to the plank step's submit button, with the given answers. */
  async function answerRetest(user: Parameters<typeof completePushUps>[0], pushUps: number, squats: number, plank: number) {
    await user.click(await screen.findByRole('button', { name: 'Start retest' }))
    await completePushUps(user, pushUps)
    await completeSquats(user, squats)
    await timePlank(user, plank)
  }

  it('runs the three steps and opens the result (AC3-AC5, AC13)', async () => {
    await seedProgram(P1)
    useRetestClock()
    const { router, user } = renderRoute('/retest')
    await answerRetest(user, 14, 18, 30)
    await user.click(screen.getByRole('button', { name: 'See my results' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Retest results' })).toBeInTheDocument()
    expect(path(router)).toBe('/retest/result')
    expect(screen.getByText('Knee Push-up → Push-up')).toBeInTheDocument()
    expect((await getSavedProgram())?.placementResult).toEqual({ pushUpsMax: 14, squats60s: 18, plankSec: 30 })
  })

  it('moves Back within /retest (AC4)', async () => {
    await seedProgram(P1)
    useRetestClock()
    const { user } = renderRoute('/retest/push-ups')
    await screen.findByRole('heading', { name: 'Push-ups' })
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/retest')
    await completePushUps(user, 14)
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/retest/push-ups')
    await completeSquats(user, 18)
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/retest/squats')
  })

  it.each(['/retest/squats', '/retest/plank'])('sends %s to the intro without earlier answers (AC4)', async (start) => {
    await seedProgram(P1)
    const { router } = renderRoute(start)
    await screen.findByRole('button', { name: 'Start retest' })
    expect(path(router)).toBe('/retest')
  })

  it.each(['/retest/push-ups', '/retest/squats', '/retest/plank'])(
    'sends %s to the intro while a workout is in progress (AC6)',
    async (start) => {
      await seedProgram(P1)
      await startSession(new Date())
      const { router } = renderRoute(start)
      await screen.findByText('Finish or end your workout first. Then you can retake the test.')
      expect(path(router)).toBe('/retest')
    },
  )

  it.each(['/retest', '/retest/push-ups', '/retest/plank', '/retest/result'])(
    'redirects %s to onboarding without a program (AC18)',
    async (start) => {
      const { router } = renderRoute(start)
      await screen.findByRole('button', { name: 'Start placement test' })
      expect(path(router)).toBe('/onboarding')
    },
  )

  it('keeps the values and offers "Try again" when saving fails (AC5)', async () => {
    await seedProgram(P1)
    useRetestClock()
    vi.mocked(saveRetest).mockRejectedValueOnce(new Error('QuotaExceededError'))
    const { router, user } = renderRoute('/retest')
    await answerRetest(user, 14, 18, 30)
    await user.click(screen.getByRole('button', { name: 'See my results' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't save your results on this device. Try again.",
    )
    expect(screen.queryByText(/QuotaExceeded/)).not.toBeInTheDocument()
    expect(path(router)).toBe('/retest/plank')
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(30)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Retest results' })).toBeInTheDocument()
  })

  it('stays on the plank step with the blocked alert when a workout started meanwhile (AC6)', async () => {
    await seedProgram(P1)
    useRetestClock()
    const { router, user } = renderRoute('/retest')
    await answerRetest(user, 14, 18, 30)
    // Another tab starts a workout before "See my results".
    await startSession(new Date())
    await user.click(screen.getByRole('button', { name: 'See my results' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Finish or end your workout first. Then you can retake the test.',
    )
    expect(path(router)).toBe('/retest/plank')
    expect(await db.placementResults.count()).toBe(1)
    expect((await getSavedProgram())?.chainLevels).toContainEqual({ chain: 'push', level: 3 })
  })

  it.each(['/retest', '/retest/result'])('shows the load error on %s (AC18)', async (start) => {
    vi.mocked(getSavedProgram).mockRejectedValueOnce(new Error('InvalidStateError: db closed'))
    renderRoute(start)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load your data on this device. Reload to try again.",
    )
    expect(screen.queryByText(/InvalidStateError/)).not.toBeInTheDocument()
  })
})

describe('the language button only on home and the intro (Hebrew language support spec AC5)', () => {
  const P = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
  const noButton = () => {
    expect(screen.queryByRole('button', { name: 'עברית' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument()
  }

  it('is on / and /onboarding', async () => {
    renderRoute('/onboarding')
    expect(await screen.findByRole('button', { name: 'עברית' })).toBeInTheDocument()
    await seedProgram(P)
    renderRoute('/')
    expect(await screen.findAllByRole('button', { name: 'עברית' })).not.toHaveLength(0)
  })

  it.each(['/onboarding/exercises', '/onboarding/push-ups'])('is not on %s', async (start) => {
    renderRoute(start)
    await screen.findByRole('heading', { level: 1 })
    noButton()
  })

  it.each(['/onboarding/result', '/history', '/exercises', '/account', '/retest'])(
    'is not on %s with a program',
    async (start) => {
      await seedProgram(P)
      renderRoute(start)
      await screen.findByRole('heading', { level: 1 })
      noButton()
    },
  )

  it('is not on the set, rest, summary or history detail screens', async () => {
    useTimerClock()
    await seedProgram(P)
    const id = await startSession(new Date())
    const { user, router } = renderRoute('/workout')
    await screen.findByTestId('set-target')
    noButton()
    await user.click(screen.getByRole('button', { name: 'Log set' }))
    await screen.findByRole('heading', { level: 1, name: 'Rest' })
    noButton()
    await user.click(screen.getByRole('button', { name: 'Skip rest' }))
    await screen.findByTestId('set-target')
    await user.click(screen.getByRole('button', { name: 'End workout' }))
    const dialog = await screen.findByRole('dialog', { name: 'End workout?' })
    await user.click(within(dialog).getByRole('button', { name: 'End workout' }))
    await screen.findByRole('heading', { level: 1, name: 'Workout done' })
    noButton()
    await act(() => router.navigate(`/history/${id}`))
    await screen.findByRole('link', { name: 'Back' })
    noButton()
  })

  it('is not on the retest steps or the retest result', async () => {
    await seedProgram(P)
    useTimerClock()
    vi.setSystemTime(new Date('2026-12-05T09:00:00.000Z'))
    const { user } = renderRoute('/retest')
    await user.click(await screen.findByRole('button', { name: 'Start retest' }))
    await screen.findByRole('heading', { name: 'Push-ups' })
    noButton()
    await completePushUps(user, 14)
    await completeSquats(user, 18)
    await timePlank(user, 30)
    await user.click(screen.getByRole('button', { name: 'See my results' }))
    await screen.findByRole('heading', { level: 1, name: 'Retest results' })
    noButton()
  })
})
