import { useMemo, type Ref, type SVGProps } from 'react'
import { FLOOR_Y, HEAD_RADIUS, figureBySlug, type ExerciseFigureData, type Pose } from './exerciseFigures'
import { PARTS, partPoints, pointsAttr, round, timeline, type Timeline } from './exerciseFigures/geometry'
import styles from './ExerciseFigure.module.css'

type ExerciseFigureProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & {
  slug: string
  /** Loop through the poses (SMIL); otherwise draw the still frame. */
  animated: boolean
  ref?: Ref<SVGSVGElement>
}

function Animate({ attribute, values, timing }: { attribute: string; values: string[]; timing: Timeline }) {
  return (
    <animate
      attributeName={attribute}
      values={values.join(';')}
      keyTimes={timing.keyTimes}
      keySplines={timing.keySplines}
      calcMode="spline"
      dur={timing.dur}
      repeatCount="indefinite"
    />
  )
}

function drawFigure(figure: ExerciseFigureData, still: Pose, animated: boolean) {
  const timing = animated && figure.poses.length > 1 ? timeline(figure) : null
  const front = figure.view === 'front'
  const strap = figure.strap
  return (
    <>
      {figure.props?.map((prop, index) => {
        const Shape = prop.kind
        // Props never reorder, so the index is a stable key.
        return <Shape key={index} points={pointsAttr(prop.points)} className={prop.accent ? styles.accent : styles.prop} />
      })}
      {figure.floor !== false && <line x1={4} y1={FLOOR_Y} x2={116} y2={FLOOR_Y} className={styles.floor} />}
      {strap && (
        <polyline points={pointsAttr([strap, still.nearHand])} className={styles.accent}>
          {timing && (
            <Animate
              attribute="points"
              values={timing.frames.map((pose) => pointsAttr([strap, pose.nearHand]))}
              timing={timing}
            />
          )}
        </polyline>
      )}
      {PARTS.map((part) => (
        <polyline
          key={part}
          points={partPoints(still, part)}
          className={part.startsWith('far') && !front ? styles.far : styles.body}
        >
          {timing && <Animate attribute="points" values={timing.frames.map((pose) => partPoints(pose, part))} timing={timing} />}
        </polyline>
      ))}
      <circle cx={round(still.head[0])} cy={round(still.head[1])} r={HEAD_RADIUS} className={styles.body}>
        {timing && (
          <>
            <Animate attribute="cx" values={timing.frames.map((pose) => String(round(pose.head[0])))} timing={timing} />
            <Animate attribute="cy" values={timing.frames.map((pose) => String(round(pose.head[1])))} timing={timing} />
          </>
        )}
      </circle>
    </>
  )
}

/**
 * A stick-figure drawing of one exercise in a `0 0 120 80` viewBox, colored by
 * tokens. An exercise with no drawing renders an empty box of the same size
 * (exercise illustrations AC20).
 */
export function ExerciseFigure({ slug, animated, className, ref, ...svgProps }: ExerciseFigureProps) {
  const figure = figureBySlug(slug)
  const still = figure?.poses[figure.still]
  const classes = [styles.figure, className].filter(Boolean).join(' ')
  // The figure data is a module constant, so the drawing (and its SMIL values)
  // is built once, not on every parent render such as each countdown tick.
  const drawing = useMemo(() => (figure && still ? drawFigure(figure, still, animated) : null), [figure, still, animated])
  return (
    <svg ref={ref} viewBox="0 0 120 80" className={classes} {...svgProps}>
      {drawing}
    </svg>
  )
}
