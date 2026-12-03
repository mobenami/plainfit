import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as workoutRepository from '../data/workoutRepository'
import { unlockAudio } from '../platform/feedback'
import { renderRoute, seedProgram } from '../test/renderRoute'

const { endSession, logSet, startSession } = workoutRepository

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))
vi.mock('../data/workoutRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/workoutRepository')>()
  return { ...actual, startSession: vi.fn(actual.startSession) }
})

afterEach(() => {
  vi.useRealTimers()
})

// seedProgram assigns the program on 2026-12-03 09:00 UTC.
const P2 = { pushUpsMax: 10, squats60s: 30, plankSec: 60 }

function fakeToday(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(iso))
}

describe('HomeScreen', () => {
  it('shows the program, the next workout and "Start workout" (workout spec AC1)', async () => {
    await seedProgram(P2)
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'PlainFit' })).toBeInTheDocument()
    expect(screen.getByText('Intermediate Full Body')).toBeInTheDocument()
    expect(screen.getByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(screen.queryByText('Workout in progress')).not.toBeInTheDocument()
  })

  it('starts a workout, unlocks audio and opens the player (AC2)', async () => {
    await seedProgram(P2)
    const { router, user } = renderRoute('/')
    await user.click(await screen.findByRole('button', { name: 'Start workout' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Push-up' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/workout')
    expect(unlockAudio).toHaveBeenCalled()
  })

  it('offers "Resume workout" with a workout in progress (AC3)', async () => {
    await seedProgram(P2)
    await startSession(new Date())
    const { router, user } = renderRoute('/')
    expect(await screen.findByText('Workout in progress')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start workout' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Resume workout' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Push-up' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/workout')
  })

  it('shows the deload note in week 5 (AC5)', async () => {
    await seedProgram(P2)
    fakeToday('2026-12-31T09:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText('Deload week: one set fewer per exercise.')).toBeInTheDocument()
  })

  it('welcomes the user back after 7+ days off, and puts deload first when both apply (AC5)', async () => {
    await seedProgram(P2)
    const id = await startSession(new Date('2026-12-04T09:00:00.000Z'))
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 8 }, new Date('2026-12-04T09:05:00.000Z'))
    await endSession(id, new Date('2026-12-04T09:30:00.000Z'))

    fakeToday('2026-12-12T09:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText("Welcome back. Today's targets are a bit lighter.")).toBeInTheDocument()
    cleanup()

    fakeToday('2026-12-31T09:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText('Deload week: one set fewer per exercise.')).toBeInTheDocument()
    expect(screen.queryByText("Welcome back. Today's targets are a bit lighter.")).not.toBeInTheDocument()
  })

  it('shows the start error and keeps "Start workout" when starting fails (AC21a)', async () => {
    await seedProgram(P2)
    vi.mocked(workoutRepository.startSession).mockRejectedValueOnce(new Error('disk full'))
    const { router, user } = renderRoute('/')
    await user.click(await screen.findByRole('button', { name: 'Start workout' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't start the workout on this device. Try again.",
    )
    expect(router.state.location.pathname).toBe('/')
    await user.click(screen.getByRole('button', { name: 'Start workout' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Push-up' })).toBeInTheDocument()
  })
})
