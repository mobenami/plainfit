import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { stubReducedMotion } from '../test/matchMedia'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

const original = window.matchMedia

afterEach(() => {
  window.matchMedia = original
})

describe('usePrefersReducedMotion (exercise illustrations AC15)', () => {
  it('is false when the browser has no matchMedia', () => {
    // Safe: simulates a browser without matchMedia (jsdom has none either).
    window.matchMedia = undefined as unknown as typeof window.matchMedia
    const { result } = renderHook(() => usePrefersReducedMotion())
    expect(result.current).toBe(false)
  })

  it('is true on the first render when the system asks for reduced motion', () => {
    stubReducedMotion(true)
    const values: boolean[] = []
    renderHook(() => values.push(usePrefersReducedMotion()))
    expect(values[0]).toBe(true)
  })

  it('follows a change of the setting and unsubscribes on unmount', () => {
    const media = stubReducedMotion(false)
    const { result, unmount } = renderHook(() => usePrefersReducedMotion())
    expect(result.current).toBe(false)
    act(() => media.set(true))
    expect(result.current).toBe(true)
    unmount()
    expect(media.listeners.size).toBe(0)
  })
})
