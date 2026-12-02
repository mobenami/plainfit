import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HomeScreen } from './HomeScreen'

describe('HomeScreen', () => {
  it('shows the app name as the page heading', () => {
    render(<HomeScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'PlainFit' })).toBeInTheDocument()
  })
})
