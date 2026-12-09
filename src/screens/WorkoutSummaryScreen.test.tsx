import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '../data/db'
import {
  endSession,
  getActiveSession,
  logSet,
  rateExercise,
  skipExercise,
  startSession,
  switchToEasier,
} from '../data/workoutRepository'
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
const ADVANCED = { pushUpsMax: 30, squats60s: 50, plankSec: 100 }
const path = (router: { state: { location: { pathname: string } } }) => router.state.location.pathname

/** Logs `results` per position (rated Good) and ends the workout. */
async function playAndEnd(results: Record<number, number[]>, extra?: (id: string) => Promise<void>) {
  const now = new Date()
  const id = await startSession(now)
  await extra?.(id)
  for (const [position, values] of Object.entries(results)) {
    for (const [i, result] of values.entries()) {
      await logSet({ sessionId: id, position: Number(position), setNumber: i + 1, result }, now)
    }
    await rateExercise({ sessionId: id, position: Number(position), rating: 'good' })
  }
  await endSession(id, now)
}

describe('WorkoutSummaryScreen (spec AC26-AC28)', () => {
  it('lists the logged exercises and a level-up card, with one vibration', async () => {
    await seedProgram(P1)
    await playAndEnd({ 1: [9, 8], 2: [10, 10] })
    renderRoute('/workout/summary')
    expect(await screen.findByRole('heading', { level: 1, name: 'Workout done' })).toBeInTheDocument()
    expect(screen.getByText('Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(screen.getByText('Bodyweight Squat: 9, 8 reps')).toBeInTheDocument()
    expect(screen.getByText('Knee Push-up: 10, 10 reps')).toBeInTheDocument()
    expect(screen.queryByText(/Glute Bridge/)).not.toBeInTheDocument()
    const cards = screen.getAllByTestId('level-change')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('Level up: Knee Push-up → Push-up')
    expect(cards[0]).toHaveTextContent('Body rigid, chest to fist height from floor, full lockout.')
    expect(vibrate).toHaveBeenCalledTimes(1)
  })

  it('shows "Next time" cards for a level down and "Too hard / pain", with no vibration', async () => {
    await seedProgram(P1)
    await playAndEnd({ 1: [9, 9] }, async (id) => {
      await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, new Date())
    })
    renderRoute('/workout/summary')
    const cards = await screen.findAllByTestId('level-change')
    expect(cards.map((c) => c.textContent)).toEqual(['Next time: Incline Push-up'])
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('shows an extra-set card at the top level', async () => {
    await seedProgram(ADVANCED)
    await playAndEnd({ 4: [12, 12, 12] }, async (id) => {
      for (const position of [1, 2, 3]) await skipExercise({ sessionId: id, position })
    })
    renderRoute('/workout/summary')
    const cards = await screen.findAllByTestId('level-change')
    expect(cards.map((c) => c.textContent)).toEqual(['Next time: 4 sets of Elevated Single-leg Hip Thrust'])
  })

  it('splits a switched slot into one line per variant', async () => {
    await seedProgram(P1)
    const now = new Date()
    const id = await startSession(now)
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, now)
    await logSet({ sessionId: id, position: 1, setNumber: 2, result: 9 }, now)
    await rateExercise({ sessionId: id, position: 1, rating: 'good' })
    await logSet({ sessionId: id, position: 2, setNumber: 1, result: 3 }, now)
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, now)
    await logSet({ sessionId: id, position: 2, setNumber: 2, result: 6 }, now)
    expect((await getActiveSession())?.sets).toHaveLength(4)
    await endSession(id, now)
    renderRoute('/workout/summary')
    expect(await screen.findByText('Knee Push-up: 3 reps')).toBeInTheDocument()
    expect(screen.getByText('Incline Push-up: 6 reps')).toBeInTheDocument()
  })

  it('goes home on "Done" and keeps the screen awake', async () => {
    const request = vi.fn(async () => ({ released: false, release: vi.fn(async () => undefined) }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
    await seedProgram(P1)
    await playAndEnd({ 1: [9] })
    const { router, user } = renderRoute('/workout/summary')
    await user.click(await screen.findByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(path(router)).toBe('/')
    expect(request).toHaveBeenCalledWith('screen')
  })

  it('redirects home without an ended workout, and to onboarding without a program', async () => {
    const first = renderRoute('/workout/summary')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(first.router)).toBe('/onboarding')
    cleanup()
    await seedProgram(P1)
    expect(await db.workoutSessions.count()).toBe(0)
    const second = renderRoute('/workout/summary')
    await screen.findByRole('button', { name: 'Start workout' })
    expect(path(second.router)).toBe('/')
  })
})

describe('WorkoutSummaryScreen: exercise thumbnails (exercise illustrations AC7, AC8)', () => {
  const thumbnailOf = (element: HTMLElement) => within(element).getByTestId('exercise-thumbnail').dataset.exercise

  it('shows a thumbnail on each line and the new variant on a level-up card', async () => {
    await seedProgram(P1)
    await playAndEnd({ 1: [9, 8], 2: [10, 10] })
    renderRoute('/workout/summary')
    const squat = await screen.findByText('Bodyweight Squat: 9, 8 reps')
    expect(thumbnailOf(squat)).toBe('bodyweight_squat')
    expect(thumbnailOf(screen.getByText('Knee Push-up: 10, 10 reps'))).toBe('knee_push_up')
    const card = screen.getByTestId('level-change')
    expect(thumbnailOf(card)).toBe('push_up')
  })

  it('shows the easier variant on a "Next time" card', async () => {
    await seedProgram(P1)
    await playAndEnd({ 1: [9, 9] }, async (id) => {
      await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, new Date())
    })
    renderRoute('/workout/summary')
    expect(thumbnailOf(await screen.findByTestId('level-change'))).toBe('incline_push_up')
  })

  it('shows the exercise on an extra-set card', async () => {
    await seedProgram(ADVANCED)
    await playAndEnd({ 4: [12, 12, 12] }, async (id) => {
      for (const position of [1, 2, 3]) await skipExercise({ sessionId: id, position })
    })
    renderRoute('/workout/summary')
    expect(thumbnailOf(await screen.findByTestId('level-change'))).toBe('elevated_single_leg_hip_thrust')
  })

  it('shows each variant of a switched slot on its own line', async () => {
    await seedProgram(P1)
    const now = new Date()
    const id = await startSession(now)
    await skipExercise({ sessionId: id, position: 1 })
    await logSet({ sessionId: id, position: 2, setNumber: 1, result: 3 }, now)
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, now)
    await logSet({ sessionId: id, position: 2, setNumber: 2, result: 6 }, now)
    await endSession(id, now)
    renderRoute('/workout/summary')
    expect(thumbnailOf(await screen.findByText('Knee Push-up: 3 reps'))).toBe('knee_push_up')
    expect(thumbnailOf(screen.getByText('Incline Push-up: 6 reps'))).toBe('incline_push_up')
  })
})
