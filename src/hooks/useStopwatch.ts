import { useCallback, useEffect, useState } from 'react'
import type { TimerStatus } from './useCountdown'

const TICK_MS = 250

/**
 * A stopwatch measured from timestamps, so a hidden tab or a locked phone
 * loses no time. `elapsedSec` is whole seconds, rounded down (47.8 s → 47).
 */
export function useStopwatch() {
  const [status, setStatus] = useState<Exclude<TimerStatus, 'finished'>>('idle')
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [frozenAt, setFrozenAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (status !== 'running') return
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [status])

  const elapsedMs = startedAt === null ? 0 : (frozenAt ?? now) - startedAt
  const elapsedSec = Math.max(0, Math.floor(elapsedMs / 1000))

  const start = useCallback(() => {
    const t = Date.now()
    setStartedAt(t)
    setNow(t)
    setFrozenAt(null)
    setStatus('running')
  }, [])

  /** Stops and returns the whole seconds elapsed. */
  const stop = useCallback((): number => {
    const t = Date.now()
    setFrozenAt(t)
    setStatus('stopped')
    return startedAt === null ? 0 : Math.max(0, Math.floor((t - startedAt) / 1000))
  }, [startedAt])

  return { status, elapsedSec, start, stop, restart: start }
}
