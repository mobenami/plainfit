import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute, seedProgram } from '../test/renderRoute'

describe('PlacementResultScreen (spec AC26–AC29)', () => {
  it('shows the program, results and both days at the starting levels', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
    const { user, router } = renderRoute('/onboarding/result')

    expect(await screen.findByRole('heading', { level: 1, name: 'Your program' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument()
    expect(
      screen.getByText('2 sets, moderate reps, 60 s rest. Build the habit and learn the movements.'),
    ).toBeInTheDocument()
    expect(screen.getByText('3 days a week · about 20 min')).toBeInTheDocument()
    expect(screen.getByText('Push-ups: 3')).toBeInTheDocument()
    expect(screen.getByText('Squats in 60 s: 25')).toBeInTheDocument()
    expect(screen.getByText('Plank: 40 s')).toBeInTheDocument()

    const dayA = screen.getByRole('region', { name: 'Full Body A' })
    expect(within(dayA).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Glute Bridge',
      'Superman',
      'Plank',
    ])
    const dayB = screen.getByRole('region', { name: 'Full Body B' })
    expect(within(dayB).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Calf Raise',
      'Superman',
      'Dead Bug',
      'Knee Side Plank',
    ])

    await user.click(screen.getByRole('button', { name: 'Go to home' }))
    expect(await screen.findByText('Next workout: Full Body A')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('shows the minutes of the assigned program', async () => {
    await seedProgram({ pushUpsMax: 25, squats60s: 45, plankSec: 90 })
    renderRoute('/onboarding/result')
    expect(await screen.findByText('3 days a week · about 40 min')).toBeInTheDocument()
  })
})
