import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubReducedMotion } from '../test/matchMedia'
import { ExerciseDemo } from './ExerciseDemo'
import { setDisplayedLanguage } from '../i18n/languageStore'

const original = window.matchMedia

afterEach(() => {
  window.matchMedia = original
  vi.restoreAllMocks()
})

describe('ExerciseDemo (exercise illustrations AC11, AC13–AC15)', () => {
  it('is an animated image named "How to do <exercise>"', () => {
    render(<ExerciseDemo slug="bodyweight_squat" />)
    const image = screen.getByRole('img', { name: 'How to do Bodyweight Squat' })
    expect(image.querySelector('animate')).toBeInTheDocument()
  })

  it('pauses and plays with one toggle button', async () => {
    const pause = vi.fn()
    const unpause = vi.fn()
    // jsdom has no SMIL timeline controls; stand in for the browser's.
    Object.assign(SVGSVGElement.prototype, { pauseAnimations: pause, unpauseAnimations: unpause })
    render(<ExerciseDemo slug="bodyweight_squat" />)

    const button = screen.getByRole('button', { name: 'Pause demo' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    expect(pause).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Play demo' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Play demo' }))
    expect(unpause).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Pause demo' })).toHaveAttribute('aria-pressed', 'false')

    Reflect.deleteProperty(SVGSVGElement.prototype, 'pauseAnimations')
    Reflect.deleteProperty(SVGSVGElement.prototype, 'unpauseAnimations')
  })

  it('toggles without SMIL support (no timeline controls)', async () => {
    render(<ExerciseDemo slug="plank" />)
    await userEvent.click(screen.getByRole('button', { name: 'Pause demo' }))
    expect(screen.getByRole('button', { name: 'Play demo' })).toBeInTheDocument()
  })

  it('starts playing again when mounted anew (the next set screen)', async () => {
    const { unmount } = render(<ExerciseDemo slug="plank" />)
    await userEvent.click(screen.getByRole('button', { name: 'Pause demo' }))
    unmount()
    render(<ExerciseDemo slug="plank" />)
    expect(screen.getByRole('button', { name: 'Pause demo' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('is a still image with no toggle under reduced motion, from the first render', () => {
    stubReducedMotion(true)
    const { container } = render(<ExerciseDemo slug="bodyweight_squat" />)
    expect(screen.getByRole('img', { name: 'How to do Bodyweight Squat' })).toBeInTheDocument()
    expect(container.querySelector('animate')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('ExerciseDemo in Hebrew (Hebrew language support spec AC9, AC10)', () => {
  it('names the image and the toggle in Hebrew, with the Hebrew exercise name', () => {
    setDisplayedLanguage('he')
    render(<ExerciseDemo slug="push_up" />)
    expect(screen.getByRole('img', { name: 'איך עושים שכיבת סמיכה' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'השהה הדגמה' })).toBeInTheDocument()
  })
})
