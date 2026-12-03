// End-of-timer cues: one short tone (Web Audio, no file, works offline) and a
// vibration where supported. iOS plays audio only after a user gesture, so call
// unlockAudio() from the tap that starts a timer.

const TONE_HZ = 880
const TONE_SECONDS = 0.25

let audioContext: AudioContext | null = null

function createContext(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null
  return new window.AudioContext()
}

/** Creates or resumes the audio context. Call from a user gesture. */
export function unlockAudio(): void {
  audioContext ??= createContext()
  if (audioContext && audioContext.state === 'suspended') {
    // Resume can reject if the browser still blocks audio. The visual and
    // vibration cues still fire, so a blocked tone is not an error state.
    audioContext.resume().catch(() => {
      audioContext = null
    })
  }
}

/** Plays one short tone. Without Web Audio support it does nothing. */
export function playTone(): void {
  audioContext ??= createContext()
  if (!audioContext) return
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.frequency.value = TONE_HZ
  gain.gain.setValueAtTime(0.3, audioContext.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + TONE_SECONDS)
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  oscillator.start()
  oscillator.stop(audioContext.currentTime + TONE_SECONDS)
}

/** Vibrates where the Vibration API exists (not iOS). */
export function vibrate(pattern: number | number[] = 200): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(pattern)
  }
}

/** Test helper: forget the cached audio context. */
export function resetAudioForTests(): void {
  audioContext = null
}
