import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../data/db'
import { saveOnboarding } from '../data/onboardingRepository'
import {
  advance,
  completePushUps,
  completeSquats,
  renderRoute,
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
  return { ...actual, saveOnboarding: vi.fn(actual.saveOnboarding) }
})

beforeEach(useTimerClock)
afterEach(() => {
  vi.useRealTimers()
})

async function openPlank() {
  const ctx = renderRoute('/onboarding/push-ups')
  await completePushUps(ctx.user, 3)
  await completeSquats(ctx.user, 25)
  return ctx
}

describe('PlankScreen (spec AC17–AC20, AC25)', () => {
  it('shows the instruction, the plank cue and Start', async () => {
    await openPlank()
    expect(
      screen.getByText(
        'Hold a forearm plank as long as you can with good form. Tap Stop when your hips drop or you need to rest.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Forearms and toes, squeeze glutes, ribs down.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it('times the hold from 0 s and prefills whole seconds on Stop', async () => {
    const { user } = await openPlank()
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByRole('timer', { name: 'Time held' })).toHaveTextContent('0 s')
    advance(47_800)
    expect(screen.getByRole('timer', { name: 'Time held' })).toHaveTextContent('47 s')
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(47)
    expect(screen.getByRole('button', { name: 'Restart' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See my program' })).toBeInTheDocument()
  })

  it('restarts the stopwatch at 0 s', async () => {
    const { user } = await openPlank()
    await timePlank(user, 30)
    await user.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.getByRole('timer', { name: 'Time held' })).toHaveTextContent('0 s')
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })

  it('saves the adjusted results and shows the program', async () => {
    const { user, router } = await openPlank()
    await timePlank(user, 38)
    await setStepper(user, 'Seconds held', 40)
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(await screen.findByRole('heading', { name: 'Your program' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/onboarding/result')
    expect(vi.mocked(saveOnboarding)).toHaveBeenCalledWith(
      expect.objectContaining({ results: { pushUpsMax: 3, squats60s: 25, plankSec: 40 } }),
    )
    expect(await db.placementResults.count()).toBe(1)
  })

  it('shows an error, keeps the values and retries with "Try again"', async () => {
    vi.mocked(saveOnboarding).mockRejectedValueOnce(new Error('QuotaExceededError'))
    const { user } = await openPlank()
    await timePlank(user, 40)
    await user.click(screen.getByRole('button', { name: 'See my program' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't save your results on this device. Try again.",
    )
    expect(screen.queryByText('QuotaExceededError')).not.toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(40)
    expect(screen.queryByRole('button', { name: 'See my program' })).not.toBeInTheDocument()
    expect(await db.userPrograms.count()).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Your program' })).toBeInTheDocument()
    expect(await db.userPrograms.count()).toBe(1)
  })

  it('hides the old error after Restart, until the next save fails', async () => {
    vi.mocked(saveOnboarding).mockRejectedValueOnce(new Error('QuotaExceededError'))
    const { user } = await openPlank()
    await timePlank(user, 40)
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    await screen.findByRole('alert')

    await user.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    advance(30_000)
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See my program' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('saves 0 seconds when "Seconds held" is left empty', async () => {
    const { user } = await openPlank()
    await timePlank(user, 40)
    await user.clear(screen.getByRole('spinbutton', { name: 'Seconds held' }))
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    await screen.findByRole('heading', { name: 'Your program' })
    expect(vi.mocked(saveOnboarding)).toHaveBeenLastCalledWith(
      expect.objectContaining({ results: { pushUpsMax: 3, squats60s: 25, plankSec: 0 } }),
    )
  })

  it('goes back to squats', async () => {
    const { user, router } = await openPlank()
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('heading', { name: 'Squats in 60 seconds' })
    expect(router.state.location.pathname).toBe('/onboarding/squats')
  })
})

describe('PlankScreen: demo (exercise illustrations AC17a, AC17b)', () => {
  const demo = () => screen.getByRole('img', { name: 'How to do Plank' })

  it('shows the plank demo before, during and after the hold, and while entering the seconds', async () => {
    const { user } = await openPlank()
    expect(demo()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByRole('timer', { name: 'Time held' })).toBeInTheDocument()
    expect(demo()).toBeInTheDocument()
    advance(30_000)
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(30)
    expect(demo()).toBeInTheDocument()
  })
})
