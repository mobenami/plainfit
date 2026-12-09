import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playTone, vibrate } from '../platform/feedback'
import { advance, completePushUps, renderRoute, setStepper, useTimerClock } from '../test/renderRoute'

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))

beforeEach(useTimerClock)
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

async function openSquats() {
  const ctx = renderRoute('/onboarding/push-ups')
  await completePushUps(ctx.user, 3)
  return ctx
}

describe('SquatsScreen (spec AC12–AC16)', () => {
  it('shows the instruction, the squat cue and Start timer', async () => {
    await openSquats()
    expect(
      screen.getByText(
        'Do as many bodyweight squats as you can in 60 seconds. Rest if you need to; the clock keeps running.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Feet shoulder width, hips below knees if comfortable, heels down.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start timer' })).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
  })

  it('counts down from 60 s, ends with a tone and "Time\'s up", then asks for the count', async () => {
    const { user } = await openSquats()
    await user.click(screen.getByRole('button', { name: 'Start timer' }))
    const timer = screen.getByRole('timer', { name: 'Time left' })
    expect(timer).toHaveTextContent('60 s')
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    advance(1_000)
    expect(timer).toHaveTextContent('59 s')
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()

    advance(59_000)
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('0 s')
    expect(screen.getByText("Time's up")).toBeInTheDocument()
    expect(playTone).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('spinbutton', { name: 'Squats done' })).toHaveValue(0)
    expect(screen.getByRole('button', { name: 'Restart timer' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()
  })

  it('stops early without the tone', async () => {
    const { user } = await openSquats()
    await user.click(screen.getByRole('button', { name: 'Start timer' }))
    advance(20_000)
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('40 s')
    expect(screen.queryByText("Time's up")).not.toBeInTheDocument()
    expect(playTone).not.toHaveBeenCalled()
    expect(screen.getByRole('spinbutton', { name: 'Squats done' })).toBeInTheDocument()
  })

  it('restarts the countdown at 60 s', async () => {
    const { user } = await openSquats()
    await user.click(screen.getByRole('button', { name: 'Start timer' }))
    advance(60_000)
    await user.click(screen.getByRole('button', { name: 'Restart timer' }))
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('60 s')
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })

  it('goes to the plank step and keeps the count when coming back', async () => {
    const { user, router } = await openSquats()
    await user.click(screen.getByRole('button', { name: 'Start timer' }))
    advance(60_000)
    await setStepper(user, 'Squats done', 25)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Plank hold' })
    expect(router.state.location.pathname).toBe('/onboarding/plank')
    await user.click(screen.getByRole('link', { name: 'Back' }))
    expect(await screen.findByRole('spinbutton', { name: 'Squats done' })).toHaveValue(25)
  })

  it('restarts the timer after coming back from the plank step', async () => {
    const { user } = await openSquats()
    await user.click(screen.getByRole('button', { name: 'Start timer' }))
    advance(60_000)
    await setStepper(user, 'Squats done', 25)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Plank hold' })
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await user.click(await screen.findByRole('button', { name: 'Restart timer' }))
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('60 s')
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    advance(60_000)
    expect(screen.getByText("Time's up")).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Squats done' })).toHaveValue(25)
  })

  it('goes back to push-ups with the value kept', async () => {
    const { user } = await openSquats()
    await user.click(screen.getByRole('link', { name: 'Back' }))
    expect(await screen.findByRole('spinbutton', { name: 'Push-ups done' })).toHaveValue(3)
  })
})

describe('SquatsScreen: demo (exercise illustrations AC17a–AC17c)', () => {
  const demo = () => screen.getByRole('img', { name: 'How to do Bodyweight Squat' })

  it('shows the squat demo before, during and after the countdown, and while entering the count', async () => {
    const { user } = await openSquats()
    expect(demo()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start timer' }))
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('60 s')
    expect(demo()).toBeInTheDocument()
    advance(60_000)
    expect(screen.getByText("Time's up")).toBeInTheDocument()
    expect(demo()).toBeInTheDocument()
    await setStepper(user, 'Squats done', 20)
    expect(demo()).toBeInTheDocument()
    expect(playTone).toHaveBeenCalledTimes(1)
  })
})
