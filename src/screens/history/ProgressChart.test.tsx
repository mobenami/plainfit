import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ChainSeries, ProgressPoint } from '../../domain/history'
import { ProgressChart } from './ProgressChart'

const point = (date: string, exerciseSlug: string, exercise: string, value: number): ProgressPoint => ({
  date,
  exerciseSlug,
  exercise,
  value,
  best: `${value} reps`,
})

const push: ChainSeries = {
  chain: 'push',
  title: 'Push-up',
  points: [
    point('Dec 1', 'knee_push_up', 'Knee Push-up', 10),
    point('Dec 3', 'push_up', 'Push-up', 6),
    point('Dec 5', 'push_up', 'Push-up', 7),
  ],
}

describe('ProgressChart (history spec AC16-AC17)', () => {
  it('names the figure and the chart, and lists every point in a table', () => {
    render(<ProgressChart series={push} />)
    const figure = screen.getByRole('figure', { name: 'Push-up progress' })
    expect(within(figure).getByRole('img', { name: 'Push-up: best set per workout' })).toBeInTheDocument()
    const rows = within(figure).getAllByRole('row').map((r) =>
      within(r).queryAllByRole('cell').map((c) => c.textContent),
    )
    expect(within(figure).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Date',
      'Exercise',
      'Best set',
    ])
    expect(rows.slice(1)).toEqual([
      ['Dec 1', 'Knee Push-up', '10 reps'],
      ['Dec 3', 'Push-up', '6 reps'],
      ['Dec 5', 'Push-up', '7 reps'],
    ])
  })

  it('labels the first and last values and each variant change on the chart', () => {
    render(<ProgressChart series={push} />)
    const chart = screen.getByRole('img', { name: 'Push-up: best set per workout' })
    // Outer spans repeat their children's text; keep the leaf labels.
    const leaves = [...chart.querySelectorAll('span')]
      .filter((s) => s.children.length === 0 && s.textContent)
      .map((s) => s.textContent)
    expect(leaves).toEqual(['10 reps', 'Push-up', '7 reps'])
  })

  it('draws a single point without error', () => {
    render(<ProgressChart series={{ ...push, points: [point('Dec 1', 'push_up', 'Push-up', 6)] }} />)
    expect(screen.getByRole('img', { name: 'Push-up: best set per workout' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(2)
  })
})
