import { useEffect, useState } from 'react'

export type WakeLockState = 'off' | 'on' | 'unavailable'

/**
 * Keeps the screen awake while `active`. Browsers release the lock when the
 * page is hidden, so it is requested again when the page becomes visible.
 * Without the API, or if the browser refuses (battery saver, no permission),
 * the state is 'unavailable': timers still work, the screen may just dim.
 */
export function useWakeLock(active: boolean): WakeLockState {
  const [state, setState] = useState<WakeLockState>('off')
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator

  useEffect(() => {
    if (!active || !supported) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false

    const markUnavailable = () => {
      if (!cancelled) setState('unavailable')
    }
    // Releasing a lock we are dropping anyway: if it fails, the browser frees
    // it when the page is hidden or closed, and no UI state depends on it.
    const forgetLock = () => {
      sentinel = null
    }
    const request = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((s) => {
        if (cancelled) {
          s.release().catch(forgetLock)
          return
        }
        sentinel = s
        setState('on')
      }, markUnavailable)
    }
    const onVisibility = () => {
      if (sentinel === null || sentinel.released) request()
    }

    request()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      sentinel?.release().catch(forgetLock)
      setState('off')
    }
  }, [active, supported])

  if (!active) return 'off'
  return supported ? state : 'unavailable'
}
