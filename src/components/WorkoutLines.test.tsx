import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WorkoutLines } from './WorkoutLines'

describe('WorkoutLines', () => {
  it('renders one list item per line', () => {
    render(<WorkoutLines lines={['Bodyweight Squat: 9, 8 reps', 'Plank: 20 s']} />)
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bodyweight Squat: 9, 8 reps',
      'Plank: 20 s',
    ])
  })

  it('says "No sets logged." without lines', () => {
    render(<WorkoutLines lines={[]} />)
    expect(screen.getByText('No sets logged.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})
