import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStopwatch } from './useStopwatch'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('useStopwatch (spec AC18, AC19, AC18a)', () => {
  it('counts up in whole seconds from 0', () => {
    const { result } = renderHook(() => useStopwatch())
    expect(result.current.status).toBe('idle')
    act(() => result.current.start())
    expect(result.current.elapsedSec).toBe(0)
    advance(3_000)
    expect(result.current.elapsedSec).toBe(3)
  })

  it('stops, rounds down and returns the seconds held', () => {
    const { result } = renderHook(() => useStopwatch())
    act(() => result.current.start())
    advance(47_800)
    let held = -1
    act(() => {
      held = result.current.stop()
    })
    expect(held).toBe(47)
    advance(10_000)
    expect(result.current.status).toBe('stopped')
    expect(result.current.elapsedSec).toBe(47)
  })

  it('restarts from 0', () => {
    const { result } = renderHook(() => useStopwatch())
    act(() => result.current.start())
    advance(10_000)
    act(() => {
      result.current.stop()
    })
    act(() => result.current.restart())
    expect(result.current.status).toBe('running')
    expect(result.current.elapsedSec).toBe(0)
  })

  it('counts real time while the page is hidden', () => {
    const { result } = renderHook(() => useStopwatch())
    act(() => result.current.start())
    advance(5_000)
    vi.setSystemTime(Date.now() + 20_000)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current.elapsedSec).toBe(25)
  })
})
