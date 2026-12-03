import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute, seedProgram } from '../test/renderRoute'

describe('HomeScreen (spec AC30)', () => {
  it('shows the saved program and the next workout, with no workout button yet', async () => {
    await seedProgram({ pushUpsMax: 10, squats60s: 30, plankSec: 60 })
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'PlainFit' })).toBeInTheDocument()
    expect(screen.getByText('Intermediate Full Body')).toBeInTheDocument()
    expect(screen.getByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
