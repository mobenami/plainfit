import { useState } from 'react'
import { useCountdown } from '../../hooks/useCountdown'
import { unlockAudio } from '../../platform/feedback'

type Phase = 'ready' | 'running' | 'done'
type Side = 'left' | 'right'

/**
 * A seconds set (spec AC9, AC10): a countdown from the target, then the
 * seconds held. Per side, the countdown runs for the left side and then the
 * right, and the result is the lower of the two. `onCue` runs when a
 * countdown reaches 0 (tone and vibration).
 */
export function useTimedSet(target: number, perSide: boolean, onCue: () => void) {
  const [phase, setPhase] = useState<Phase>('ready')
  const [side, setSide] = useState<Side>('left')
  const [leftHeld, setLeftHeld] = useState<number | null>(null)
  const [held, setHeld] = useState(target)

  const finish = (seconds: number) => {
    if (perSide && side === 'left') {
      setLeftHeld(seconds)
      setSide('right')
      setPhase('ready')
      return
    }
    setHeld(perSide && leftHeld !== null ? Math.min(leftHeld, seconds) : seconds)
    setPhase('done')
  }

  const countdown = useCountdown(target, () => {
    onCue()
    finish(target)
  })

  const start = () => {
    unlockAudio()
    countdown.start()
    setPhase('running')
  }
  const stop = () => {
    // Whole seconds done at the tap, not at the last tick: 12.6 s → 12, 13.1 s → 13.
    const elapsedMs = countdown.stop()
    finish(Math.min(target, Math.floor(elapsedMs / 1000)))
  }
  const restart = () => {
    setSide('left')
    setLeftHeld(null)
    start()
  }

  return {
    phase,
    side,
    remaining: countdown.remaining,
    timerShown: countdown.status !== 'idle',
    timeUp: countdown.status === 'finished',
    held,
    setHeld,
    start,
    stop,
    restart,
  }
}
