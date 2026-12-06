import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { saveRetest } from '../data/retestRepository'
import { renderRoute, seedProgram } from '../test/renderRoute'

const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const now = new Date('2026-12-05T12:00:00.000Z')

const changes = () =>
  within(screen.getByRole('region', { name: 'What changed' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)

describe('RetestResultScreen (retest spec AC13-AC15)', () => {
  it('shows the results with the previous ones, and a raised chain', async () => {
    await seedProgram(P1)
    await saveRetest({ results: { pushUpsMax: 14, squats60s: 18, plankSec: 30 }, now })
    const { router, user } = renderRoute('/retest/result')
    expect(await screen.findByRole('heading', { level: 1, name: 'Retest results' })).toBeInTheDocument()
    expect(screen.getByText('Push-ups: 14 (was 3)')).toBeInTheDocument()
    expect(screen.getByText('Squats in 60 s: 18 (was 15)')).toBeInTheDocument()
    expect(screen.getByText('Plank: 30 s (was 25 s)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'What changed' })).toBeInTheDocument()
    expect(changes()).toEqual(['Knee Push-up → Push-up'])
    expect(
      screen.getByText('You alternate the two workouts: A, B, A one week, then B, A, B the next.'),
    ).toBeInTheDocument()
    const dayA = screen.getByRole('region', { name: 'Workout A: Push, legs and hips' })
    expect(within(dayA).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat',
      'Push-up',
      'Glute Bridge',
      'Superman',
      'Plank',
    ])
    expect(screen.getByRole('region', { name: 'Workout B: Push, legs and core' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Go to home' }))
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(router.state.location.pathname).toBe('/')
  })

  it('shows a program change with its description and frequency', async () => {
    await seedProgram(P1)
    await saveRetest({ results: { pushUpsMax: 10, squats60s: 35, plankSec: 60 }, now })
    renderRoute('/retest/result')
    await screen.findByRole('heading', { level: 1, name: 'Retest results' })
    const items = changes()
    expect(items[0]).toContain('New program: Intermediate Full Body')
    expect(items[0]).toMatch(/3 days a week · about \d+ min/)
    expect(items.slice(1)).toEqual([
      'Knee Push-up → Push-up',
      'Bodyweight Squat → Split Squat',
      'Superman → Prone Y-T-W',
      'Glute Bridge → Single-leg Glute Bridge',
      'Plank → Plank with Shoulder Taps',
      'Calf Raise → Single-leg Calf Raise',
      'Dead Bug → Tuck Hollow Hold',
      'Knee Side Plank → Side Plank',
    ])
    expect(screen.getByRole('region', { name: 'Workout B: Shoulders, legs and core' })).toBeInTheDocument()
  })

  it('says when nothing changed', async () => {
    await seedProgram(P1)
    await saveRetest({ results: P1, now })
    renderRoute('/retest/result')
    await screen.findByRole('heading', { level: 1, name: 'Retest results' })
    expect(changes()).toEqual(['Your program and levels stay the same.'])
  })

  it('redirects home with no retest yet', async () => {
    await seedProgram(P1)
    const { router } = renderRoute('/retest/result')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(router.state.location.pathname).toBe('/')
  })
})
