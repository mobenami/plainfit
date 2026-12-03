import { afterEach, describe, expect, it, vi } from 'vitest'
import { playTone, resetAudioForTests, unlockAudio, vibrate } from './feedback'

afterEach(() => {
  resetAudioForTests()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'vibrate')
})

function stubAudioContext(state: AudioContextState = 'running') {
  const oscillator = {
    frequency: { value: 0 },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
  const gain = {
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  }
  const context = {
    state,
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => undefined),
    createOscillator: vi.fn(() => oscillator),
    createGain: vi.fn(() => gain),
  }
  const ctor = vi.fn(function AudioContext() {
    return context
  })
  vi.stubGlobal('AudioContext', ctor)
  return { context, oscillator, ctor }
}

describe('feedback (spec AC14)', () => {
  it('plays one short tone', () => {
    const { oscillator } = stubAudioContext()
    playTone()
    expect(oscillator.start).toHaveBeenCalledTimes(1)
    expect(oscillator.stop).toHaveBeenCalledTimes(1)
  })

  it('resumes a suspended context on unlock and reuses it', () => {
    const { context, ctor } = stubAudioContext('suspended')
    unlockAudio()
    expect(context.resume).toHaveBeenCalled()
    playTone()
    expect(ctor).toHaveBeenCalledTimes(1)
  })

  it('does nothing without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(() => {
      unlockAudio()
      playTone()
    }).not.toThrow()
  })

  it('vibrates where supported', () => {
    const vibrateFn = vi.fn(() => true)
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrateFn })
    vibrate()
    expect(vibrateFn).toHaveBeenCalledWith(200)
  })

  it('does nothing without the Vibration API', () => {
    expect(() => vibrate()).not.toThrow()
  })
})
