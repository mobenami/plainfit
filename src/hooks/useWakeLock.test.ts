import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useWakeLock } from './useWakeLock'

function fakeSentinel() {
  const sentinel = {
    released: false,
    release: vi.fn(async () => {
      sentinel.released = true
    }),
  }
  return sentinel
}

function installWakeLock(request: () => Promise<unknown>) {
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request: vi.fn(request) },
  })
}

afterEach(() => {
  // Remove the stub so other tests see jsdom's navigator (no wakeLock).
  Reflect.deleteProperty(navigator, 'wakeLock')
})

describe('useWakeLock (spec AC13, AC18)', () => {
  it('is unavailable without the API and does not throw', () => {
    const { result } = renderHook(() => useWakeLock(true))
    expect(result.current).toBe('unavailable')
  })

  it('is off while inactive and requests nothing', () => {
    installWakeLock(async () => fakeSentinel())
    const { result } = renderHook(() => useWakeLock(false))
    expect(result.current).toBe('off')
    expect(navigator.wakeLock.request).not.toHaveBeenCalled()
  })

  it('requests a screen lock while active and releases it when inactive', async () => {
    const sentinel = fakeSentinel()
    installWakeLock(async () => sentinel)
    const { result, rerender } = renderHook(({ active }) => useWakeLock(active), {
      initialProps: { active: true },
    })
    await waitFor(() => expect(result.current).toBe('on'))
    expect(navigator.wakeLock.request).toHaveBeenCalledWith('screen')
    rerender({ active: false })
    expect(sentinel.release).toHaveBeenCalled()
    expect(result.current).toBe('off')
  })

  it('becomes unavailable when the browser refuses', async () => {
    installWakeLock(async () => {
      throw new DOMException('denied', 'NotAllowedError')
    })
    const { result } = renderHook(() => useWakeLock(true))
    await waitFor(() => expect(result.current).toBe('unavailable'))
  })

  it('requests again when the page becomes visible after a release', async () => {
    const first = fakeSentinel()
    const second = fakeSentinel()
    const sentinels = [first, second]
    installWakeLock(async () => sentinels.shift())
    const { result } = renderHook(() => useWakeLock(true))
    await waitFor(() => expect(result.current).toBe('on'))
    first.released = true // the browser releases the lock when the page is hidden
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(navigator.wakeLock.request).toHaveBeenCalledTimes(2)
  })
})
