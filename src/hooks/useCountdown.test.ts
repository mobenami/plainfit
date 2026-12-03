import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCountdown } from './useCountdown'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

function setup() {
  const onFinish = vi.fn()
  const hook = renderHook(() => useCountdown(60, onFinish))
  return { ...hook, onFinish }
}

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('useCountdown (spec AC13, AC14, AC18a)', () => {
  it('is idle at the full duration before start', () => {
    const { result } = setup()
    expect(result.current.status).toBe('idle')
    expect(result.current.remaining).toBe(60)
  })

  it('counts down in whole seconds, rounding up', () => {
    const { result } = setup()
    act(() => result.current.start())
    expect(result.current.remaining).toBe(60)
    advance(500)
    expect(result.current.remaining).toBe(60)
    advance(500)
    expect(result.current.remaining).toBe(59)
    advance(58_000)
    expect(result.current.remaining).toBe(1)
    expect(result.current.status).toBe('running')
  })

  it('finishes at 0 and calls onFinish once', () => {
    const { result, onFinish } = setup()
    act(() => result.current.start())
    advance(60_000)
    expect(result.current.remaining).toBe(0)
    expect(result.current.status).toBe('finished')
    advance(5_000)
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('stops early without calling onFinish and freezes the time', () => {
    const { result, onFinish } = setup()
    act(() => result.current.start())
    advance(12_000)
    act(() => result.current.stop())
    advance(60_000)
    expect(result.current.status).toBe('stopped')
    expect(result.current.remaining).toBe(48)
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('restarts from the full duration', () => {
    const { result } = setup()
    act(() => result.current.start())
    advance(60_000)
    act(() => result.current.restart())
    expect(result.current.status).toBe('running')
    expect(result.current.remaining).toBe(60)
  })

  it('counts real time while the page is hidden', () => {
    const { result } = setup()
    act(() => result.current.start())
    // Intervals are throttled while hidden: jump the clock without firing them.
    vi.setSystemTime(Date.now() + 20_000)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current.remaining).toBe(40)
  })

  it('calls onFinish once when an interval tick and visibilitychange land together', () => {
    const { result, onFinish } = setup()
    act(() => result.current.start())
    vi.setSystemTime(Date.now() + 75_000)
    // Both events in one act: neither sees the re-render that ends the effect.
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(250)
    })
    expect(result.current.status).toBe('finished')
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('shows finished when the countdown ran out while hidden', () => {
    const { result, onFinish } = setup()
    act(() => result.current.start())
    vi.setSystemTime(Date.now() + 75_000)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current.status).toBe('finished')
    expect(result.current.remaining).toBe(0)
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('adds seconds while running (workout spec AC15)', () => {
    const { result, onFinish } = setup()
    act(() => result.current.start())
    advance(50_000)
    expect(result.current.remaining).toBe(10)
    act(() => result.current.addSeconds(15))
    expect(result.current.remaining).toBe(25)
    advance(20_000)
    expect(onFinish).not.toHaveBeenCalled()
    advance(5_000)
    expect(result.current.status).toBe('finished')
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('counts toward the new end while hidden past the old one (workout spec AC16)', () => {
    const { result, onFinish } = setup()
    act(() => result.current.start())
    act(() => result.current.addSeconds(15))
    vi.setSystemTime(Date.now() + 65_000)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current.status).toBe('running')
    expect(result.current.remaining).toBe(10)
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('ignores added seconds when not running, and a restart drops them', () => {
    const { result } = setup()
    act(() => result.current.addSeconds(15))
    expect(result.current.remaining).toBe(60)
    act(() => result.current.start())
    act(() => result.current.addSeconds(15))
    act(() => result.current.restart())
    expect(result.current.remaining).toBe(60)
  })

  it('returns the time run at the moment of stop, between ticks', () => {
    const { result } = setup()
    act(() => result.current.start())
    advance(12_900)
    vi.setSystemTime(Date.now() + 200)
    let elapsed = 0
    act(() => {
      elapsed = result.current.stop()
    })
    expect(elapsed).toBe(13_100)
  })
})
