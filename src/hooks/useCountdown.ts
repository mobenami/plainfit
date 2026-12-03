import { useCallback, useEffect, useRef, useState } from 'react'

export type TimerStatus = 'idle' | 'running' | 'stopped' | 'finished'

const TICK_MS = 250

/**
 * A countdown measured from timestamps, so a hidden tab or a locked phone
 * loses no time: the interval only triggers re-renders. `remaining` rounds up,
 * so it reads the full duration at start and 0 only once finished.
 * `onFinish` runs once when the countdown reaches 0 (not when stopped).
 * `addSeconds` moves the end while running ("+15 s" on the rest screen).
 */
export function useCountdown(durationSec: number, onFinish?: () => void) {
  const [status, setStatus] = useState<TimerStatus>('idle')
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [frozenAt, setFrozenAt] = useState<number | null>(null)
  const [extraSec, setExtraSec] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const onFinishRef = useRef(onFinish)

  useEffect(() => {
    onFinishRef.current = onFinish
  })

  useEffect(() => {
    if (status !== 'running' || startedAt === null) return
    const endAt = startedAt + (durationSec + extraSec) * 1000
    // The interval and visibilitychange can both fire before React re-renders
    // and cleans up this effect: finish (and call onFinish) only once.
    let finished = false
    const tick = () => {
      if (finished) return
      const t = Date.now()
      if (t >= endAt) {
        finished = true
        setFrozenAt(endAt)
        setStatus('finished')
        onFinishRef.current?.()
      } else {
        setNow(t)
      }
    }
    const id = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [status, startedAt, durationSec, extraSec])

  const elapsedMs = startedAt === null ? 0 : (frozenAt ?? now) - startedAt
  const remaining = Math.max(0, Math.ceil(durationSec + extraSec - elapsedMs / 1000))

  const start = useCallback(() => {
    const t = Date.now()
    setStartedAt(t)
    setNow(t)
    setFrozenAt(null)
    setExtraSec(0)
    setStatus('running')
  }, [])

  /** Stops early. Returns the milliseconds run at the moment of the tap (0 if not running). */
  const stop = useCallback((): number => {
    if (status !== 'running' || startedAt === null) return 0
    const t = Date.now()
    setFrozenAt(t)
    setStatus('stopped')
    return t - startedAt
  }, [status, startedAt])

  const addSeconds = useCallback(
    (seconds: number) => {
      if (status === 'running') setExtraSec((extra) => extra + seconds)
    },
    [status],
  )

  return { status, remaining, start, stop, restart: start, addSeconds }
}
