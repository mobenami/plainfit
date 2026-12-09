import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WorkoutLines } from './WorkoutLines'

const lines = [
  { exerciseSlug: 'bodyweight_squat', text: 'Bodyweight Squat: 9, 8 reps' },
  { exerciseSlug: 'plank', text: 'Plank: 20 s' },
]

describe('WorkoutLines', () => {
  it('renders one list item per line', () => {
    render(<WorkoutLines lines={lines} />)
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat: 9, 8 reps',
      'Plank: 20 s',
    ])
  })

  it('shows no thumbnails unless asked (home last workout)', () => {
    render(<WorkoutLines lines={lines} />)
    expect(screen.queryByTestId('exercise-thumbnail')).not.toBeInTheDocument()
  })

  it("shows each line's exercise thumbnail with thumbnails on, text unchanged (exercise illustrations AC7, AC9)", () => {
    render(<WorkoutLines lines={lines} thumbnails />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => within(li).getByTestId('exercise-thumbnail').dataset.exercise)).toEqual([
      'bodyweight_squat',
      'plank',
    ])
    expect(items.map((li) => li.textContent)).toEqual(['Bodyweight Squat: 9, 8 reps', 'Plank: 20 s'])
  })

  it('says "No sets logged." without lines, with no thumbnail', () => {
    render(<WorkoutLines lines={[]} thumbnails />)
    expect(screen.getByText('No sets logged.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.queryByTestId('exercise-thumbnail')).not.toBeInTheDocument()
  })
})
