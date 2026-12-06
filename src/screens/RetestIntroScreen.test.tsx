import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { startSession } from '../data/workoutRepository'
import { unlockAudio } from '../platform/feedback'
import { renderRoute, seedProgram } from '../test/renderRoute'

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))

const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }

describe('RetestIntroScreen (retest spec AC3, AC6)', () => {
  it('explains the retest and starts it at the push-ups step', async () => {
    await seedProgram(P1)
    const { router, user } = renderRoute('/retest')
    expect(await screen.findByRole('heading', { level: 1, name: 'Placement retest' })).toBeInTheDocument()
    expect(
      screen.getByText('The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/')
    await user.click(screen.getByRole('button', { name: 'Start retest' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Push-ups' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/retest/push-ups')
  })

  it('with a workout in progress, says to finish it and offers "Resume workout"', async () => {
    await seedProgram(P1)
    await startSession(new Date())
    const { router, user } = renderRoute('/retest')
    expect(
      await screen.findByText('Finish or end your workout first. Then you can retake the test.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start retest' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Resume workout' }))
    await screen.findByRole('heading', { level: 1, name: 'Bodyweight Squat' })
    expect(router.state.location.pathname).toBe('/workout')
    expect(unlockAudio).toHaveBeenCalled()
  })
})
