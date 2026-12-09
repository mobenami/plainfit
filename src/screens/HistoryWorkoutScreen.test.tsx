import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { endSession, logSet, rateExercise, startSession } from '../data/workoutRepository'
import { vibrate } from '../platform/feedback'
import { renderRoute, seedProgram } from '../test/renderRoute'

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))

afterEach(() => {
  Reflect.deleteProperty(navigator, 'wakeLock')
})

const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const now = new Date('2026-12-03T12:00:00.000Z')

describe('HistoryWorkoutScreen (history spec AC14)', () => {
  it('shows the label, date, lines and level-change cards, without Done, vibration or wake lock', async () => {
    const request = vi.fn(async () => ({ released: false, release: vi.fn(async () => undefined) }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
    await seedProgram(P1)
    const id = await startSession(now)
    for (const [position, results] of [[1, [9, 8]], [2, [10, 10]]] as const) {
      for (const [i, result] of results.entries()) {
        await logSet({ sessionId: id, position, setNumber: i + 1, result }, now)
      }
      await rateExercise({ sessionId: id, position, rating: 'good' })
    }
    await endSession(id, now)

    const { router, user } = renderRoute(`/history/${id}`)
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Workout A: Push, legs and hips' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Dec 3')).toBeInTheDocument()
    expect(screen.getByText('Bodyweight Squat: 9, 8 reps')).toBeInTheDocument()
    expect(screen.getByText('Knee Push-up: 10, 10 reps')).toBeInTheDocument()
    const cards = screen.getAllByTestId('level-change')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('Level up: Knee Push-up → Push-up')
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()
    expect(vibrate).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()

    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('heading', { level: 1, name: 'History' })
    expect(router.state.location.pathname).toBe('/history')
  })

  it('redirects an unknown id and the workout in progress to /history', async () => {
    await seedProgram(P1)
    const first = renderRoute(`/history/${crypto.randomUUID()}`)
    await screen.findByRole('heading', { level: 1, name: 'History' })
    expect(first.router.state.location.pathname).toBe('/history')
    cleanup()

    const active = await startSession(now)
    const second = renderRoute(`/history/${active}`)
    await screen.findByRole('heading', { level: 1, name: 'History' })
    expect(second.router.state.location.pathname).toBe('/history')
  })
})

describe('HistoryWorkoutScreen: exercise thumbnails (exercise illustrations AC7, AC8)', () => {
  it('shows a thumbnail on each line and on the level-change card', async () => {
    await seedProgram(P1)
    const id = await startSession(now)
    for (const [position, results] of [[1, [9, 8]], [2, [10, 10]]] as const) {
      for (const [i, result] of results.entries()) {
        await logSet({ sessionId: id, position, setNumber: i + 1, result }, now)
      }
      await rateExercise({ sessionId: id, position, rating: 'good' })
    }
    await endSession(id, now)
    renderRoute(`/history/${id}`)
    const squat = await screen.findByText('Bodyweight Squat: 9, 8 reps')
    expect(within(squat).getByTestId('exercise-thumbnail')).toHaveAttribute('data-exercise', 'bodyweight_squat')
    expect(within(screen.getByText('Knee Push-up: 10, 10 reps')).getByTestId('exercise-thumbnail')).toHaveAttribute(
      'data-exercise',
      'knee_push_up',
    )
    expect(within(screen.getByTestId('level-change')).getByTestId('exercise-thumbnail')).toHaveAttribute(
      'data-exercise',
      'push_up',
    )
  })
})
