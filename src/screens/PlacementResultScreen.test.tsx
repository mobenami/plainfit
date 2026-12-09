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

    const rotation = screen.getByText(
      'You alternate the two workouts: A, B, A one week, then B, A, B the next.',
    )
    expect(screen.queryByText(/Full Body [AB]/)).not.toBeInTheDocument()

    const dayA = screen.getByRole('region', { name: 'Workout A: Push, legs and hips' })
    // The line sits between the results and the workout lists (workout names spec AC5).
    const following = Node.DOCUMENT_POSITION_FOLLOWING
    expect(screen.getByText('Plank: 40 s').compareDocumentPosition(rotation) & following).toBeTruthy()
    expect(rotation.compareDocumentPosition(dayA) & following).toBeTruthy()
    expect(within(dayA).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Glute Bridge',
      'Superman',
      'Plank',
    ])
    const dayB = screen.getByRole('region', { name: 'Workout B: Push, legs and core' })
    expect(within(dayB).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Calf Raise',
      'Superman',
      'Dead Bug',
      'Knee Side Plank',
    ])

    await user.click(screen.getByRole('button', { name: 'Go to home' }))
    expect(await screen.findByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('names the intermediate workouts (workout names spec AC4)', async () => {
    await seedProgram({ pushUpsMax: 10, squats60s: 30, plankSec: 60 })
    renderRoute('/onboarding/result')
    expect(
      await screen.findByRole('region', { name: 'Workout A: Push, legs and hips' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Workout B: Shoulders, legs and core' })).toBeInTheDocument()
  })

  it('shows the minutes of the assigned program', async () => {
    await seedProgram({ pushUpsMax: 25, squats60s: 45, plankSec: 90 })
    renderRoute('/onboarding/result')
    expect(await screen.findByText('3 days a week · about 40 min')).toBeInTheDocument()
  })
})

describe('PlacementResultScreen: exercise thumbnails (exercise illustrations AC5, AC9)', () => {
  it("shows each day exercise's thumbnail before its name", async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
    renderRoute('/onboarding/result')
    const dayA = await screen.findByRole('region', { name: 'Workout A: Push, legs and hips' })
    const items = within(dayA).getAllByRole('listitem')
    expect(items.map((li) => within(li).getByTestId('exercise-thumbnail').dataset.exercise)).toEqual([
      'bodyweight_squat',
      'knee_push_up',
      'glute_bridge',
      'superman',
      'plank',
    ])
    expect(items.map((li) => li.textContent)).toEqual(['Bodyweight Squat', 'Knee Push-up', 'Glute Bridge', 'Superman', 'Plank'])
    const dayB = screen.getByRole('region', { name: 'Workout B: Push, legs and core' })
    expect(within(dayB).getAllByTestId('exercise-thumbnail')).toHaveLength(6)
  })
})
