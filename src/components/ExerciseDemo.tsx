import { useRef, useState } from 'react'
import { exerciseBySlug } from '../data/catalog'
import { useCatalog, useT } from '../hooks/useLanguage'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'
import { ExerciseFigure } from './ExerciseFigure'
import styles from './ExerciseDemo.module.css'

/**
 * The looping demo of an exercise (exercise illustrations AC10–AC15): an image
 * "How to do <name>" with a "Pause demo" / "Play demo" toggle on its corner.
 * With reduced motion it is a still image and has no toggle. The pause state
 * lives here, so each mount (each set screen) starts playing.
 */
export function ExerciseDemo({ slug }: { slug: string }) {
  const reducedMotion = usePrefersReducedMotion()
  const [paused, setPaused] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const t = useT()
  const name = exerciseBySlug(slug, useCatalog()).name

  const toggle = () => {
    const svg = svgRef.current
    // jsdom and very old browsers have no SMIL timeline controls.
    if (svg && typeof svg.pauseAnimations === 'function') {
      if (paused) svg.unpauseAnimations()
      else svg.pauseAnimations()
    }
    setPaused(!paused)
  }

  return (
    <div className={styles.demo}>
      <ExerciseFigure ref={svgRef} slug={slug} animated={!reducedMotion} role="img" aria-label={t.common.howToDo(name)} />
      {!reducedMotion && (
        <button
          type="button"
          className={styles.toggle}
          aria-label={paused ? t.common.playDemo : t.common.pauseDemo}
          aria-pressed={paused}
          onClick={toggle}
        >
          {/* U+FE0E asks for the text style, so iOS doesn't draw a colored emoji. */}
          <span aria-hidden="true">{paused ? '\u25B6\uFE0E' : '❚❚'}</span>
        </button>
      )}
    </div>
  )
}
