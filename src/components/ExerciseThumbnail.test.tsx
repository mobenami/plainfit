import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ExerciseThumbnail } from './ExerciseThumbnail'

describe('ExerciseThumbnail (exercise illustrations AC9)', () => {
  it('marks the exercise for tests and hides the drawing from assistive technology', () => {
    render(<ExerciseThumbnail slug="incline_push_up" />)
    const thumbnail = screen.getByTestId('exercise-thumbnail')
    expect(thumbnail).toHaveAttribute('data-exercise', 'incline_push_up')
    expect(thumbnail.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it("adds no text to the list item it sits in", () => {
    render(
      <ul>
        <li>
          <ExerciseThumbnail slug="incline_push_up" />
          Incline Push-up
        </li>
      </ul>,
    )
    expect(screen.getByRole('listitem').textContent).toBe('Incline Push-up')
  })

  it('is a still drawing', () => {
    render(<ExerciseThumbnail slug="burpee" />)
    expect(screen.getByTestId('exercise-thumbnail').querySelector('animate')).not.toBeInTheDocument()
  })
})
