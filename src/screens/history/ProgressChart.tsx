import type { ChainSeries } from '../../domain/history'
import { useT } from '../../hooks/useLanguage'
import styles from './ProgressChart.module.css'

/** Where a point sits in the plot, in percent: x from the left, y from the top. */
function positions(values: number[]): { x: number; y: number }[] {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const last = values.length - 1
  return values.map((value, i) => ({
    x: last === 0 ? 50 : (i / last) * 100,
    y: max === min ? 50 : (1 - (value - min) / (max - min)) * 100,
  }))
}

function alignClass(i: number, count: number): string | undefined {
  if (count === 1) return styles.alignMid
  if (i === 0) return styles.alignStart
  return i === count - 1 ? styles.alignEnd : styles.alignMid
}

/**
 * One chain's progress (history spec AC16-AC17): best set per workout as a
 * line. The SVG draws only the line, stretched to the box; points and labels
 * are HTML so they keep their token sizes at any width. The table holds the
 * same data for screen readers.
 */
export function ProgressChart({ series }: { series: ChainSeries }) {
  const { title, points } = series
  const t = useT()
  const at = positions(points.map((p) => p.value))
  const count = points.length

  return (
    <figure className={styles.figure} aria-label={t.history.chartFigure(title)}>
      <h3 className={styles.title}>{title}</h3>
      <div className={styles.chart} role="img" aria-label={t.history.chartImage(title)}>
        <div className={styles.plot} aria-hidden="true">
          <svg className={styles.line} viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points={at.map(({ x, y }) => `${x},${y}`).join(' ')} />
          </svg>
          {points.map((point, i) => {
            const { x, y } = at[i] ?? { x: 0, y: 0 }
            const place = { left: `${x}%`, top: `${y}%` }
            const changed = i > 0 && points[i - 1]?.exerciseSlug !== point.exerciseSlug
            const showValue = i === 0 || i === count - 1
            return (
              // Points never reorder, so the index is a stable key.
              <span key={i}>
                <span className={styles.point} style={place} />
                {showValue && (
                  <span className={`${styles.label} ${styles.above} ${alignClass(i, count)}`} style={place}>
                    {point.best}
                  </span>
                )}
                {changed && (
                  <span className={`${styles.label} ${styles.below} ${alignClass(i, count)}`} style={place}>
                    {point.exercise}
                  </span>
                )}
              </span>
            )
          })}
        </div>
      </div>
      <table className="visually-hidden">
        <thead>
          <tr>
            <th scope="col">{t.history.date}</th>
            <th scope="col">{t.history.exercise}</th>
            <th scope="col">{t.history.bestSet}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point, i) => (
            <tr key={i}>
              <td>{point.date}</td>
              <td>{point.exercise}</td>
              <td>{point.best}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
