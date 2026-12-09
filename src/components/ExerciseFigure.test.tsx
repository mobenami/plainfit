import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ExerciseFigure } from './ExerciseFigure'

describe('ExerciseFigure (exercise illustrations AC13, AC15, AC20)', () => {
  it('loops through the poses when animated', () => {
    const { container } = render(<ExerciseFigure slug="bodyweight_squat" animated />)
    const animations = container.querySelectorAll('animate')
    expect(animations.length).toBeGreaterThan(0)
    for (const animation of animations) expect(animation.getAttribute('repeatCount')).toBe('indefinite')
  })

  it('draws the still frame with no animation otherwise', () => {
    const { container } = render(<ExerciseFigure slug="bodyweight_squat" animated={false} />)
    expect(container.querySelector('animate')).not.toBeInTheDocument()
    expect(container.querySelectorAll('polyline')).toHaveLength(5)
    expect(container.querySelector('circle')).toBeInTheDocument()
    expect(container.querySelector('line')).toBeInTheDocument()
  })

  it('animates the towel strap with the hand', () => {
    const { container } = render(<ExerciseFigure slug="towel_door_row" animated />)
    const moving = [...container.querySelectorAll('polyline')].filter((line) => line.querySelector('animate'))
    expect(moving).toHaveLength(6) // the strap and the 5 body parts; the door and handle stay still
  })

  it('renders an empty box for an exercise with no drawing, without throwing', () => {
    const { container } = render(<ExerciseFigure slug="unknown_exercise" animated />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('viewBox', '0 0 120 80')
    expect(svg?.childElementCount).toBe(0)
  })

  it('passes accessibility attributes to the svg', () => {
    const { container } = render(<ExerciseFigure slug="plank" animated={false} role="img" aria-label="How to do Plank" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-label', 'How to do Plank')
  })
})
