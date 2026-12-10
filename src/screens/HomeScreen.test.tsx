import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as retestRepository from '../data/retestRepository'
import * as workoutRepository from '../data/workoutRepository'
import { App } from '../app/App'
import { routes } from '../app/router'
import { setDisplayedLanguage } from '../i18n/languageStore'
import { unlockAudio } from '../platform/feedback'
import { renderRoute, seedProgram } from '../test/renderRoute'

const { endSession, logSet, rateExercise, startSession, switchToEasier } = workoutRepository

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))
vi.mock('../data/retestRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/retestRepository')>()
  return { ...actual, dismissRetestPrompt: vi.fn(actual.dismissRetestPrompt) }
})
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

// History spec: full home. seedProgram assigns the program on Dec 3, so week 1 is Dec 3-9.
const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, day, hour))

/** Logs `results` per slot position in order, rates each slot Good, and ends the workout. */
async function playAndEnd(day: number, results: Record<number, number[]>) {
  const now = at(day)
  const id = await startSession(now)
  for (const [position, values] of Object.entries(results)) {
    for (const [i, result] of values.entries()) {
      await logSet({ sessionId: id, position: Number(position), setNumber: i + 1, result }, now)
    }
    await rateExercise({ sessionId: id, position: Number(position), rating: 'good' })
  }
  await endSession(id, now)
  return id
}

/** Switches Knee Push-up to easier with no sets logged, then ends: a kept empty workout. */
async function endEmptyAfterTooHard(day: number) {
  const id = await startSession(at(day))
  await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, at(day))
  await endSession(id, at(day))
}

const exerciseItems = () =>
  within(screen.getByRole('list', { name: 'Next workout exercises' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)

describe('HomeScreen: full home (history spec)', () => {
  it('shows the empty state, the next workout list and the History link (AC1, AC4, AC10, AC11)', async () => {
    await seedProgram(P1)
    fakeToday('2026-12-03T12:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText('0 of 3 this week')).toBeInTheDocument()
    expect(exerciseItems()).toEqual(['Bodyweight Squat', 'Knee Push-up', 'Glute Bridge', 'Superman', 'Plank'])
    expect(screen.getByText('No workouts yet. Start your first one.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Last workout' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute('href', '/history')
    // Auth spec AC1.
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account')
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
  })

  it('counts the streak from counted workouts only (AC1-AC3, AC7)', async () => {
    await seedProgram(P1)
    await playAndEnd(3, { 1: [9] })
    await playAndEnd(5, { 1: [9] })
    await playAndEnd(7, { 1: [9] })
    await endEmptyAfterTooHard(7)
    await startSession(at(8))
    fakeToday('2026-12-08T12:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText('1-week streak · 3 of 3 this week')).toBeInTheDocument()
    expect(screen.getByText('Workout in progress')).toBeInTheDocument()
    // A, B, A ended; the empty too-hard workout keeps the day, so B is in progress,
    // listed at current levels (push dropped to Incline Push-up, never logged).
    expect(screen.getByText('Next workout: Workout B: Push, legs and core')).toBeInTheDocument()
    expect(exerciseItems()).toEqual([
      'Bodyweight Squat',
      'Incline Push-up New',
      'Calf Raise',
      'Superman',
      'Dead Bug',
      'Knee Side Plank',
    ])
  })

  it('shows the last workout and tags a new variant after a level up (AC5, AC8)', async () => {
    await seedProgram(P1)
    const id = await playAndEnd(3, { 1: [9, 9], 2: [10, 10] })
    fakeToday('2026-12-04T12:00:00.000Z')
    const { router, user } = renderRoute('/')
    expect(await screen.findByRole('heading', { level: 2, name: 'Last workout' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Workout A: Push, legs and hips · Dec 3' })
    expect(link).toHaveAttribute('href', `/history/${id}`)
    expect(screen.getByText('Bodyweight Squat: 9, 9 reps')).toBeInTheDocument()
    expect(screen.getByText('Knee Push-up: 10, 10 reps')).toBeInTheDocument()
    expect(screen.getByText('1 of 3 this week')).toBeInTheDocument()
    expect(exerciseItems()).toEqual([
      'Bodyweight Squat',
      'Push-up New',
      'Calf Raise',
      'Superman',
      'Dead Bug',
      'Knee Side Plank',
    ])
    await user.click(link)
    expect(await screen.findByRole('heading', { level: 1, name: 'Workout A: Push, legs and hips' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/history/${id}`)
  })

  it('drops the "New" tag once the variant is logged (AC5)', async () => {
    await seedProgram(P1)
    await playAndEnd(3, { 1: [9, 9], 2: [10, 10] })
    await playAndEnd(5, { 1: [9, 9], 2: [6] })
    fakeToday('2026-12-06T12:00:00.000Z')
    renderRoute('/')
    await screen.findByRole('list', { name: 'Next workout exercises' })
    expect(exerciseItems()).toContain('Push-up')
    expect(exerciseItems()).not.toContain('Push-up New')
  })

  it('shows "No sets logged." for a kept empty workout, and tags its easier variant (AC6, AC8)', async () => {
    await seedProgram(P1)
    await endEmptyAfterTooHard(3)
    fakeToday('2026-12-03T18:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText('No sets logged.')).toBeInTheDocument()
    expect(screen.getByText('0 of 3 this week')).toBeInTheDocument()
    expect(exerciseItems()).toContain('Incline Push-up New')
  })
})

// Retest spec. seedProgram assigns on Dec 3, so week 5 starts Dec 31.
describe('HomeScreen: retest prompt (retest spec AC1, AC18)', () => {
  const prompt = () => screen.queryByRole('heading', { level: 2, name: 'Time for a placement retest' })

  it('is hidden before week 5 and shown from its first day, with the deload note', async () => {
    await seedProgram(P1)
    fakeToday('2026-12-30T12:00:00.000Z')
    renderRoute('/')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(prompt()).not.toBeInTheDocument()
    cleanup()

    fakeToday('2026-12-31T12:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 2, name: 'Time for a placement retest' })).toBeInTheDocument()
    expect(
      screen.getByText("Three quick tests check that your program still fits. Your levels won't go down."),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retake test' })).toHaveAttribute('href', '/retest')
    expect(screen.getByRole('button', { name: 'Not now' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(screen.getByText('Deload week: one set fewer per exercise.')).toBeInTheDocument()
  })

  it('"Not now" hides it, and it stays hidden in a fresh render', async () => {
    await seedProgram(P1)
    fakeToday('2026-12-31T12:00:00.000Z')
    const { user } = renderRoute('/')
    await user.click(await screen.findByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(prompt()).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    cleanup()
    renderRoute('/')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(prompt()).not.toBeInTheDocument()
  })

  it('is hidden while a workout is in progress', async () => {
    await seedProgram(P1)
    await startSession(at(31))
    fakeToday('2026-12-31T12:00:00.000Z')
    renderRoute('/')
    await screen.findByText('Workout in progress')
    expect(prompt()).not.toBeInTheDocument()
  })

  it('after a retest, tags the variant it moved the user to (AC12)', async () => {
    await seedProgram(P1)
    await retestRepository.saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now: at(5) })
    fakeToday('2026-12-05T13:00:00.000Z')
    renderRoute('/')
    await screen.findByRole('list', { name: 'Next workout exercises' })
    expect(exerciseItems()).toContain('Push-up New')
  })

  it('after a program change in week 5, restarts the weeks: no deload note, no prompt, Workout A (AC10)', async () => {
    await seedProgram(P1)
    await playAndEnd(5, { 1: [9, 9] })
    await retestRepository.saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now: at(31) })
    fakeToday('2026-12-31T13:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText('Intermediate Full Body')).toBeInTheDocument()
    expect(screen.getByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(screen.queryByText('Deload week: one set fewer per exercise.')).not.toBeInTheDocument()
    expect(prompt()).not.toBeInTheDocument()
    expect(screen.getByText('0 of 3 this week')).toBeInTheDocument()
  })

  it('shows the save error when "Not now" fails, and the retry works', async () => {
    await seedProgram(P1)
    vi.mocked(retestRepository.dismissRetestPrompt).mockRejectedValueOnce(new Error('disk full'))
    fakeToday('2026-12-31T12:00:00.000Z')
    const { user } = renderRoute('/')
    await user.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save this on this device. Try again.")
    expect(prompt()).toBeInTheDocument()
    expect(screen.queryByText(/disk full/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(prompt()).not.toBeInTheDocument())
  })
})

describe('HomeScreen: exercise thumbnails (exercise illustrations AC4, AC7, AC9)', () => {
  it("shows each next exercise's thumbnail with the text unchanged, and none on the last workout", async () => {
    await seedProgram(P1)
    await playAndEnd(3, { 1: [9] })
    fakeToday('2026-12-03T12:00:00.000Z')
    renderRoute('/')
    const list = await screen.findByRole('list', { name: 'Next workout exercises' })
    const thumbnails = within(list)
      .getAllByRole('listitem')
      .map((li) => within(li).getByTestId('exercise-thumbnail').dataset.exercise)
    expect(thumbnails).toEqual(['bodyweight_squat', 'knee_push_up', 'calf_raise', 'superman', 'dead_bug', 'knee_side_plank'])
    expect(exerciseItems()).toEqual(['Bodyweight Squat', 'Knee Push-up', 'Calf Raise', 'Superman', 'Dead Bug', 'Knee Side Plank'])
    expect(screen.getByRole('heading', { name: 'Last workout' })).toBeInTheDocument()
    expect(screen.getAllByTestId('exercise-thumbnail')).toHaveLength(6)
  })

  it('keeps the "New" tag after the name', async () => {
    await seedProgram(P1)
    await endEmptyAfterTooHard(3)
    fakeToday('2026-12-03T12:00:00.000Z')
    renderRoute('/')
    const list = await screen.findByRole('list', { name: 'Next workout exercises' })
    const incline = within(list).getAllByRole('listitem')[1]
    expect(incline?.textContent).toBe('Incline Push-up New')
    expect(incline?.firstElementChild).toHaveAttribute('data-exercise', 'incline_push_up')
  })
})

describe('HomeScreen in Hebrew (Hebrew language support spec AC5, AC6, AC9-AC11)', () => {
  it('shows the language button and every label in Hebrew', async () => {
    setDisplayedLanguage('he')
    await seedProgram(P2)
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'PlainFit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'התחל אימון' })).toBeInTheDocument()
    expect(await screen.findByText('כל הגוף לבינוניים')).toBeInTheDocument()
    expect(screen.getByText('האימון הבא: אימון א׳: דחיקה, רגליים ואגן')).toBeInTheDocument()
    expect(screen.getByText('0 מתוך 3 השבוע')).toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: 'התרגילים באימון הבא' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(items).toContain('שכיבת סמיכה')
    // Only the shape letters of Prone Y-T-W may stay Latin (AC9 as amended).
    expect(items.filter((text) => /[A-Za-z]/.test((text ?? '').replace(/\b[YTWV]\b/g, '')))).toEqual([])
    expect(screen.getByText('אין עדיין אימונים. התחל את הראשון.')).toBeInTheDocument()
    for (const name of ['היסטוריה', 'תרגילים', 'חשבון']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
  })

  it('one tap switches the whole screen, loader text included, and keeps the user on home (AC6)', async () => {
    await seedProgram(P2)
    const router = createMemoryRouter(routes, { initialEntries: ['/'] })
    const user = userEvent.setup()
    render(<App router={router} />)
    expect(await screen.findByText('Intermediate Full Body')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'עברית' }))
    expect(await screen.findByText('כל הגוף לבינוניים')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'התחל אימון' })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('dir', 'rtl')
    expect(router.state.location.pathname).toBe('/')

    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(await screen.findByText('Intermediate Full Body')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start workout' })).toBeInTheDocument()
  })

  it('shows a workout logged in English with Hebrew names and units (AC11)', async () => {
    await seedProgram(P2)
    const id = await startSession(new Date())
    await logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, new Date())
    await endSession(id, new Date())
    setDisplayedLanguage('he')
    renderRoute('/')
    expect(await screen.findByRole('heading', { name: 'האימון האחרון' })).toBeInTheDocument()
    const lines = screen.getAllByRole('listitem').map((li) => li.textContent ?? '')
    const logged = lines.find((text) => text.endsWith(': 9 חזרות') || text.endsWith(': 9 חזרות לכל צד'))
    expect(logged).toBeDefined()
    expect(logged).not.toMatch(/[A-Za-z]/)
  })
})
