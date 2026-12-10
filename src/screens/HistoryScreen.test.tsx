import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { endSession, logSet, rateExercise, startSession, switchToEasier } from '../data/workoutRepository'
import { renderRoute, seedProgram } from '../test/renderRoute'
import { setDisplayedLanguage } from '../i18n/languageStore'

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))

afterEach(() => {
  vi.useRealTimers()
})

const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const at = (day: number) => new Date(Date.UTC(2026, 11, day, 12))

/** Logs `results` per slot in order, rates each Good, ends the workout. */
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

function fakeToday(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(iso))
}

const tableRows = (figureName: string) =>
  within(screen.getByRole('figure', { name: figureName }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell').map((c) => c.textContent))

describe('HistoryScreen (history spec AC12-AC17)', () => {
  it('shows the empty state with no ended workout, even with one in progress (AC13)', async () => {
    await seedProgram(P1)
    await startSession(at(3))
    const { router, user } = renderRoute('/history')
    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeInTheDocument()
    expect(screen.getByText('No workouts yet. Start your first one.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Progress' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Workouts' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(router.state.location.pathname).toBe('/')
  })

  it('lists workouts newest first, including a kept empty one, after the charts (AC12)', async () => {
    await seedProgram(P1)
    const first = await playAndEnd(3, { 1: [9, 9] })
    const id = await startSession(at(5))
    await switchToEasier({ sessionId: id, position: 2, fromSlug: 'knee_push_up' }, at(5))
    await endSession(id, at(5))
    fakeToday('2026-12-06T12:00:00.000Z')
    renderRoute('/history')

    const headings = await screen.findAllByRole('heading', { level: 2 })
    expect(headings.map((h) => h.textContent)).toEqual(['Progress', 'Workouts'])
    const workouts = screen.getByRole('heading', { name: 'Workouts' }).parentElement
    if (!workouts) throw new Error('no workouts section')
    const links = within(workouts).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual([
      'Workout B: Push, legs and core · Dec 5',
      'Workout A: Push, legs and hips · Dec 3',
    ])
    expect(links[0]).toHaveAttribute('href', `/history/${id}`)
    expect(links[1]).toHaveAttribute('href', `/history/${first}`)
  })

  it('draws one chart per chain in program order, with the AC17 example (AC15-AC17)', async () => {
    await seedProgram(P1)
    await playAndEnd(3, { 1: [9, 9], 2: [10, 10] })
    await playAndEnd(5, { 1: [10, 9], 2: [6, 5], 3: [12, 12] })
    fakeToday('2026-12-06T12:00:00.000Z')
    renderRoute('/history')

    const figures = await screen.findAllByRole('figure')
    expect(figures.map((f) => f.getAttribute('aria-label'))).toEqual([
      'Bodyweight Squat progress',
      'Push-up progress',
      'Calf Raise progress',
    ])
    expect(screen.getByRole('img', { name: 'Push-up: best set per workout' })).toBeInTheDocument()
    expect(tableRows('Push-up progress')).toEqual([
      ['Dec 3', 'Knee Push-up', '10 reps'],
      ['Dec 5', 'Push-up', '6 reps'],
    ])
    expect(tableRows('Bodyweight Squat progress')).toEqual([
      ['Dec 3', 'Bodyweight Squat', '9 reps'],
      ['Dec 5', 'Bodyweight Squat', '10 reps'],
    ])
  })
})

describe('HistoryScreen: retest link (retest spec AC2)', () => {
  it('links to the retest with no workouts and with some', async () => {
    await seedProgram(P1)
    renderRoute('/history')
    await screen.findByText('No workouts yet. Start your first one.')
    expect(screen.getByRole('link', { name: 'Retake placement test' })).toHaveAttribute('href', '/retest')
    cleanup()

    await playAndEnd(3, { 1: [9, 9] })
    renderRoute('/history')
    await screen.findByRole('heading', { level: 2, name: 'Workouts' })
    expect(screen.getByRole('link', { name: 'Retake placement test' })).toHaveAttribute('href', '/retest')
  })
})

describe('HistoryScreen in Hebrew (Hebrew language support spec AC9, AC11, AC13)', () => {
  it('lists workouts with Hebrew day labels and dates, and Hebrew chart labels', async () => {
    await seedProgram(P1)
    await playAndEnd(3, { 1: [9, 9] })
    fakeToday('2026-12-06T12:00:00.000Z')
    setDisplayedLanguage('he')
    renderRoute('/history')

    expect(await screen.findByRole('heading', { level: 1, name: 'היסטוריה' })).toBeInTheDocument()
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings.map((h) => h.textContent)).toEqual(['התקדמות', 'אימונים'])
    expect(screen.getByRole('link', { name: 'אימון א׳: דחיקה, רגליים ואגן · 3 בדצמ׳' })).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'התקדמות בסקוואט במשקל גוף' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'תאריך' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'חזרה' })).toBeInTheDocument()
  })
})
