import { act, cleanup, screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '../data/db'
import { getSoundOn } from '../data/settingsRepository'
import * as workoutRepository from '../data/workoutRepository'
import { playTone, unlockAudio, vibrate } from '../platform/feedback'
import { stubReducedMotion } from '../test/matchMedia'
import { advance, renderRoute, seedProgram, setStepper, useTimerClock } from '../test/renderRoute'
import { setDisplayedLanguage } from '../i18n/languageStore'

vi.mock('../platform/feedback', () => ({
  playTone: vi.fn(),
  vibrate: vi.fn(),
  unlockAudio: vi.fn(),
}))
vi.mock('../data/workoutRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/workoutRepository')>()
  return {
    ...actual,
    logSet: vi.fn(actual.logSet),
    rateExercise: vi.fn(actual.rateExercise),
    endSession: vi.fn(actual.endSession),
    switchToEasier: vi.fn(actual.switchToEasier),
    skipAndEnd: vi.fn(actual.skipAndEnd),
  }
})

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(navigator, 'wakeLock')
})

const P1 = { pushUpsMax: 3, squats60s: 15, plankSec: 25 }
const P2 = { pushUpsMax: 10, squats60s: 35, plankSec: 60 }

const path = (router: { state: { location: { pathname: string } } }) => router.state.location.pathname
const target = () => screen.getByTestId('set-target')
const heading = (name: string) => screen.findByRole('heading', { level: 1, name })
const click = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }))

/** Starts a workout from home and lands on its first set. */
async function startFromHome(results: typeof P1) {
  await seedProgram(results)
  const rendered = renderRoute('/')
  await rendered.user.click(await screen.findByRole('button', { name: 'Start workout' }))
  await screen.findByTestId('set-target')
  return rendered
}

/** A session in progress on `dayCode`, with the given slots skipped, opened in the player. */
async function openWith(results: typeof P1, dayCode: string, skip: number[]) {
  await seedProgram(results)
  await db.userPrograms.toCollection().modify({ nextDayCode: dayCode })
  const id = await workoutRepository.startSession(new Date())
  for (const position of skip) await workoutRepository.skipExercise({ sessionId: id, position })
  const rendered = renderRoute('/workout')
  await screen.findByTestId('set-target')
  return { ...rendered, id }
}

/** Logs every remaining set of a reps exercise at its target, rates it Good, skips rest. */
async function finishRepsSlot(user: UserEvent) {
  while (!screen.queryByRole('button', { name: /Next exercise|Finish workout/ })) {
    if (screen.queryByRole('button', { name: 'Skip rest' })) await click(user, 'Skip rest')
    await click(user, 'Log set')
    await screen.findByRole('heading', { level: 1, name: /Rest|How did/ })
  }
  const last = screen.queryByRole('button', { name: 'Finish workout' })
  await user.click(last ?? screen.getByRole('button', { name: 'Next exercise' }))
  if (!last) {
    await heading('Rest')
    await click(user, 'Skip rest')
    await screen.findByTestId('set-target')
  }
}

describe('player: a whole workout (spec AC6-AC17, AC26)', () => {
  it('plays P1 Workout A from start to summary', async () => {
    useTimerClock()
    const { user, router } = await startFromHome(P1)

    // AC6, AC8: the first set.
    expect(await heading('Bodyweight Squat')).toBeInTheDocument()
    expect(screen.getByText('Exercise 1 of 5')).toBeInTheDocument()
    expect(screen.getByText('Set 1 of 2')).toBeInTheDocument()
    expect(screen.getByText('Level 2')).toBeInTheDocument()
    expect(screen.getByText('Target')).toBeInTheDocument()
    expect(target()).toHaveTextContent('9 reps')
    expect(screen.getByRole('spinbutton', { name: 'Reps done' })).toHaveValue(9)
    expect(screen.getByRole('button', { name: 'Too hard / pain' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'End workout' })).toBeInTheDocument()

    // Cues are collapsed until asked for.
    const cues = screen.getByRole('button', { name: 'Show cues' })
    expect(cues).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText(/Feet shoulder width/)).not.toBeVisible()
    await user.click(cues)
    expect(cues).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/Feet shoulder width/)).toBeVisible()

    // AC12, AC15, AC16: rest after set 1, ending with a tone and a vibration.
    await setStepper(user, 'Reps done', 8)
    await click(user, 'Log set')
    expect(await heading('Rest')).toBeInTheDocument()
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('60 s')
    expect(screen.getByText('Up next: Bodyweight Squat, set 2 of 2')).toBeInTheDocument()
    await click(user, 'Add 15 seconds')
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('75 s')
    advance(74_000)
    expect(playTone).not.toHaveBeenCalled()
    advance(1_000)
    expect(await screen.findByText('Set 2 of 2')).toBeInTheDocument()
    expect(playTone).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledTimes(1)

    // AC13: the rating step after the slot's last set, "Good" preselected.
    await click(user, 'Log set')
    expect(await heading('How did Bodyweight Squat feel?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Good' })).toHaveAttribute('aria-pressed', 'true')
    await click(user, 'Easy')
    expect(screen.getByRole('button', { name: 'Easy' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Good' })).toHaveAttribute('aria-pressed', 'false')

    // AC14: next exercise after rest; "Skip rest" plays no tone.
    await click(user, 'Next exercise')
    expect(await heading('Rest')).toBeInTheDocument()
    expect(screen.getByText('Up next: Knee Push-up, set 1 of 2')).toBeInTheDocument()
    await click(user, 'Skip rest')
    expect(await heading('Knee Push-up')).toBeInTheDocument()
    expect(screen.getByText('Exercise 2 of 5')).toBeInTheDocument()
    expect(target()).toHaveTextContent('6 reps')
    expect(playTone).toHaveBeenCalledTimes(1)

    await finishRepsSlot(user) // Knee Push-up
    await finishRepsSlot(user) // Glute Bridge
    await finishRepsSlot(user) // Superman

    // AC9: a seconds set. Plank, target 20 s.
    expect(await heading('Plank')).toBeInTheDocument()
    expect(target()).toHaveTextContent('20 s')
    await click(user, 'Start')
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('20 s')
    advance(20_000)
    expect(await screen.findByText("Time's up")).toBeInTheDocument()
    expect(playTone).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(20)
    await click(user, 'Log set')
    await heading('Rest')
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('45 s')
    await click(user, 'Skip rest')

    // Stopped early at 12.6 s → 12, no tone.
    await click(user, 'Start')
    advance(12_600)
    await click(user, 'Stop')
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(12)
    expect(playTone).toHaveBeenCalledTimes(2)
    await click(user, 'Log set')

    // AC17: no rest after the workout's last set; the rating finishes it.
    expect(await heading('How did Plank feel?')).toBeInTheDocument()
    await click(user, 'Finish workout')
    expect(await heading('Workout done')).toBeInTheDocument()
    expect(path(router)).toBe('/workout/summary')
    expect(screen.getByText('Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(screen.getByText('Bodyweight Squat: 8, 9 reps')).toBeInTheDocument()
    expect(screen.getByText('Plank: 20, 12 s')).toBeInTheDocument()
  })

  it('counts the seconds at the moment of Stop, between timer ticks (AC9)', async () => {
    useTimerClock()
    const { user } = await openWith(P1, 'A', [1, 2, 3, 4])
    await click(user, 'Start')
    advance(12_900)
    vi.setSystemTime(Date.now() + 200)
    await click(user, 'Stop')
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(13)
  })

  it('restarts a seconds set from the start (AC9)', async () => {
    useTimerClock()
    const { user } = await openWith(P1, 'A', [1, 2, 3, 4])
    await click(user, 'Start')
    advance(5_000)
    await click(user, 'Stop')
    expect(screen.getByRole('spinbutton', { name: 'Seconds held' })).toHaveValue(5)
    await click(user, 'Restart')
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('20 s')
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
  })
})

describe('player: per side (spec AC10, AC11)', () => {
  it('shows per-side reps for P2 Split Squat', async () => {
    const { user } = await startFromHome(P2)
    await finishRepsSlot(user) // Push-up, 3 sets
    expect(await heading('Split Squat')).toBeInTheDocument()
    expect(target()).toHaveTextContent('12 reps each side')
    expect(screen.getByRole('spinbutton', { name: 'Reps done each side' })).toHaveValue(12)
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument()
  })

  it('times the left then the right side and keeps the lower (P2 Side Plank)', async () => {
    useTimerClock()
    const { user } = await openWith(P2, 'B', [1, 2, 3, 4, 5])
    expect(await heading('Side Plank')).toBeInTheDocument()
    expect(target()).toHaveTextContent('20 s each side')
    expect(screen.getByText('Left side')).toBeInTheDocument()
    await click(user, 'Start')
    advance(20_000)
    expect(await screen.findByText('Right side')).toBeInTheDocument()
    expect(playTone).toHaveBeenCalledTimes(1)
    // The left side's countdown isn't shown while the right side waits to start.
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.queryByText("Time's up")).not.toBeInTheDocument()
    await click(user, 'Start')
    advance(15_200)
    await click(user, 'Stop')
    expect(screen.getByRole('spinbutton', { name: 'Seconds held each side' })).toHaveValue(15)
    await click(user, 'Restart')
    expect(screen.getByText('Left side')).toBeInTheDocument()
  })
})

describe('player: sound (spec AC20)', () => {
  it('turns the tone off but keeps the vibration, and remembers it', async () => {
    useTimerClock()
    const { user } = await startFromHome(P1)
    await click(user, 'Log set')
    await heading('Rest')
    const sound = screen.getByRole('switch', { name: 'Sound' })
    expect(sound).toHaveAttribute('aria-checked', 'true')
    await user.click(sound)
    expect(sound).toHaveAttribute('aria-checked', 'false')
    await vi.waitFor(async () => expect(await getSoundOn()).toBe(false))
    advance(60_000)
    expect(await screen.findByText('Set 2 of 2')).toBeInTheDocument()
    expect(playTone).not.toHaveBeenCalled()
    expect(vibrate).toHaveBeenCalledTimes(1)
  })
})

describe('player: too hard / pain (spec AC18, AC19)', () => {
  it('switches to the easier variant above level 1', async () => {
    const { user } = await openWith(P1, 'A', [1])
    expect(await heading('Knee Push-up')).toBeInTheDocument()
    await click(user, 'Too hard / pain')
    const dialog = screen.getByRole('dialog', { name: 'Switch to an easier variant?' })
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(dialog).toHaveTextContent('If something hurts, stop. Sharp or lasting pain is a reason to rest.')
    expect(dialog).toHaveTextContent('Next: Incline Push-up.')

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Knee Push-up' })).toBeInTheDocument()

    await click(user, 'Too hard / pain')
    await user.click(screen.getByRole('button', { name: 'Switch to easier' }))
    expect(await heading('Incline Push-up')).toBeInTheDocument()
    expect(screen.getByText('Set 1 of 2')).toBeInTheDocument()
    expect(target()).toHaveTextContent('6 reps')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('skips the exercise at level 1, then rests and moves on', async () => {
    const { user } = await openWith(P1, 'A', [1, 2])
    expect(await heading('Glute Bridge')).toBeInTheDocument()
    await click(user, 'Too hard / pain')
    const dialog = screen.getByRole('dialog', { name: 'Skip this exercise?' })
    expect(dialog).toHaveTextContent('This is the easiest variant.')
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'Skip exercise' }))
    expect(await heading('Rest')).toBeInTheDocument()
    expect(screen.getByText('Up next: Superman, set 1 of 2')).toBeInTheDocument()
  })
})

// Choose individual exercises spec AC14, AC19.
describe('player: a picked exercise', () => {
  it('shows its catalog level; "Too hard / pain" offers only a skip that starts lighter next time', async () => {
    const { saveOnboarding } = await import('../data/onboardingRepository')
    const { assignProgram } = await import('../domain/placement')
    const { catalog } = await import('../data/catalog')
    await saveOnboarding({
      results: P1,
      assignment: assignProgram(P1, catalog, undefined, ['diamond_push_up']),
      now: new Date(),
      picks: ['diamond_push_up'],
      exerciseResults: { diamond_push_up: 10 },
    })
    const id = await workoutRepository.startSession(new Date())
    await workoutRepository.skipExercise({ sessionId: id, position: 1 })
    const { user } = renderRoute('/workout')
    expect(await heading('Diamond Push-up')).toBeInTheDocument()
    expect(screen.getByText('Level 6')).toBeInTheDocument()
    expect(target()).toHaveTextContent('6 reps')
    await click(user, 'Too hard / pain')
    const dialog = screen.getByRole('dialog', { name: 'Skip this exercise?' })
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(dialog).toHaveTextContent('If something hurts, stop. Sharp or lasting pain is a reason to rest.')
    expect(dialog).toHaveTextContent('Next time it starts lighter.')
    expect(dialog).not.toHaveTextContent('This is the easiest variant.')
    expect(within(dialog).queryByRole('button', { name: 'Switch to easier' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Skip exercise' }))
    expect(await heading('Rest')).toBeInTheDocument()
    expect(workoutRepository.switchToEasier).not.toHaveBeenCalled()
    expect((await db.workoutSessions.get(id))?.skipped).toContain(1006)
  })
})

describe('player: skipping the last exercise (spec AC18, AC23)', () => {
  /** P1 Workout B with the squat logged and slots 2-5 skipped: Knee Side Plank (level 1) is last. */
  async function onLastLevelOne(logSquat: boolean) {
    await seedProgram(P1)
    await db.userPrograms.toCollection().modify({ nextDayCode: 'B' })
    const now = new Date()
    const id = await workoutRepository.startSession(now)
    if (logSquat) {
      await workoutRepository.logSet({ sessionId: id, position: 1, setNumber: 1, result: 9 }, now)
      await workoutRepository.logSet({ sessionId: id, position: 1, setNumber: 2, result: 9 }, now)
      await workoutRepository.rateExercise({ sessionId: id, position: 1, rating: 'good' })
    } else {
      await workoutRepository.skipExercise({ sessionId: id, position: 1 })
    }
    for (const position of [2, 3, 4, 5]) await workoutRepository.skipExercise({ sessionId: id, position })
    const rendered = renderRoute('/workout')
    expect(await heading('Knee Side Plank')).toBeInTheDocument()
    await click(rendered.user, 'Too hard / pain')
    return rendered
  }

  it('ends the workout and shows the summary', async () => {
    const { user, router } = await onLastLevelOne(true)
    await user.click(screen.getByRole('button', { name: 'Skip exercise' }))
    expect(await heading('Workout done')).toBeInTheDocument()
    expect(path(router)).toBe('/workout/summary')
    expect(screen.getByText('Bodyweight Squat: 9, 9 reps')).toBeInTheDocument()
  })

  it('discards the workout and goes home when nothing was logged', async () => {
    const { user, router } = await onLastLevelOne(false)
    await user.click(screen.getByRole('button', { name: 'Skip exercise' }))
    expect(await screen.findByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(path(router)).toBe('/')
    expect(await db.workoutSessions.count()).toBe(0)
  })

  it('keeps the dialog open with the workout error when skipping and ending fails, then retries', async () => {
    const { user } = await onLastLevelOne(true)
    vi.mocked(workoutRepository.skipAndEnd).mockRejectedValueOnce(new Error('disk full'))
    const dialog = screen.getByRole('dialog', { name: 'Skip this exercise?' })
    await user.click(within(dialog).getByRole('button', { name: 'Skip exercise' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "Couldn't save your workout on this device. Try again.",
    )
    // Nothing was saved: the skip rolled back with the failed end.
    expect((await workoutRepository.getActiveSession())?.session.skipped).not.toContain(6)
    expect(screen.queryByText(/How did/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Skip exercise' }))
    expect(await heading('Workout done')).toBeInTheDocument()
  })

  it('shows "Finish workout" if every slot is done but the workout has not ended', async () => {
    await seedProgram(P1)
    const id = await workoutRepository.startSession(new Date())
    for (const position of [1, 2, 3, 4, 5]) await workoutRepository.skipExercise({ sessionId: id, position })
    const { user } = renderRoute('/workout')
    expect(await heading('Workout A: Push, legs and hips')).toBeInTheDocument()
    await click(user, 'Finish workout')
    expect(await screen.findByRole('button', { name: 'Start workout' })).toBeInTheDocument()
  })
})

describe('player: saving and errors (spec AC21, AC21a)', () => {
  it('keeps the too-hard dialog open with the error when switching fails, then retries', async () => {
    const { user } = await openWith(P1, 'A', [1])
    vi.mocked(workoutRepository.switchToEasier).mockRejectedValueOnce(new Error('disk full'))
    await click(user, 'Too hard / pain')
    const dialog = screen.getByRole('dialog', { name: 'Switch to an easier variant?' })
    await user.click(within(dialog).getByRole('button', { name: 'Switch to easier' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "Couldn't save your workout on this device. Try again.",
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Knee Push-up' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Switch to easier' }))
    expect(await heading('Incline Push-up')).toBeInTheDocument()
  })

  it('keeps the value and retries when a set fails to save', async () => {
    const { user } = await startFromHome(P1)
    vi.mocked(workoutRepository.logSet).mockRejectedValueOnce(new Error('disk full'))
    await setStepper(user, 'Reps done', 7)
    await click(user, 'Log set')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't save this set on this device. Try again.",
    )
    expect(screen.getByRole('spinbutton', { name: 'Reps done' })).toHaveValue(7)
    await click(user, 'Log set')
    expect(await heading('Rest')).toBeInTheDocument()
    expect((await db.sets.toArray()).map((s) => s.result)).toEqual([7])
  })

  it('saves a set once on a double tap', async () => {
    const { user } = await startFromHome(P1)
    await user.dblClick(screen.getByRole('button', { name: 'Log set' }))
    await heading('Rest')
    expect(await db.sets.count()).toBe(1)
  })

  it('unlocks audio on "Log set" after a reload, so the rest tone can play on iOS', async () => {
    await seedProgram(P1)
    await workoutRepository.startSession(new Date())
    const { user } = renderRoute('/workout')
    await screen.findByTestId('set-target')
    expect(unlockAudio).not.toHaveBeenCalled()
    await click(user, 'Log set')
    await heading('Rest')
    expect(unlockAudio).toHaveBeenCalled()
  })

  it('shows the workout error when a rating fails, then retries', async () => {
    const { user } = await startFromHome(P1)
    await click(user, 'Log set')
    await screen.findByRole('button', { name: 'Skip rest' })
    await click(user, 'Skip rest')
    await click(user, 'Log set')
    await heading('How did Bodyweight Squat feel?')
    vi.mocked(workoutRepository.rateExercise).mockRejectedValueOnce(new Error('disk full'))
    await click(user, 'Next exercise')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't save your workout on this device. Try again.",
    )
    await click(user, 'Next exercise')
    expect(await heading('Rest')).toBeInTheDocument()
  })

  it('keeps the end dialog open with the error when ending fails', async () => {
    const { user } = await startFromHome(P1)
    await click(user, 'Log set')
    await screen.findByRole('button', { name: 'Skip rest' })
    await click(user, 'Skip rest')
    await click(user, 'End workout')
    vi.mocked(workoutRepository.endSession).mockRejectedValueOnce(new Error('disk full'))
    const dialog = screen.getByRole('dialog', { name: 'End workout?' })
    await user.click(within(dialog).getByRole('button', { name: 'End workout' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "Couldn't save your workout on this device. Try again.",
    )
    await user.click(within(dialog).getByRole('button', { name: 'End workout' }))
    expect(await heading('Workout done')).toBeInTheDocument()
  })
})

describe('player: resume (spec AC22, AC40)', () => {
  it('resumes at the next set with the same target after a reload', async () => {
    const { user } = await startFromHome(P1)
    await finishRepsSlot(user) // squat: 2 sets, rated
    await click(user, 'Log set') // Knee Push-up set 1
    await heading('Rest')
    cleanup()
    // Another level change must not move the session's target.
    await db.userChainLevels.put({ chain: 'push', level: 4, updatedAt: new Date().toISOString() })
    renderRoute('/workout')
    expect(await heading('Knee Push-up')).toBeInTheDocument()
    expect(screen.getByText('Set 2 of 2')).toBeInTheDocument()
    expect(target()).toHaveTextContent('6 reps')
  })

  it('resumes at the rating step when an exercise is logged but not rated', async () => {
    const { user } = await startFromHome(P1)
    await click(user, 'Log set')
    await screen.findByRole('button', { name: 'Skip rest' })
    await click(user, 'Skip rest')
    await click(user, 'Log set')
    await heading('How did Bodyweight Squat feel?')
    cleanup()
    renderRoute('/workout')
    expect(await heading('How did Bodyweight Squat feel?')).toBeInTheDocument()
  })
})

describe('player: ending (spec AC23-AC25)', () => {
  it('discards a workout with nothing logged and keeps the next workout', async () => {
    const { user, router } = await startFromHome(P1)
    await click(user, 'End workout')
    const dialog = screen.getByRole('dialog', { name: 'End workout?' })
    expect(dialog).toHaveTextContent('Nothing is logged yet.')
    expect(within(dialog).getByRole('button', { name: 'Keep going' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'End workout' }))
    expect(await screen.findByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(path(router)).toBe('/')
    expect(screen.getByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(await db.workoutSessions.count()).toBe(0)
  })

  it('after "Too hard / pain" with nothing logged, ending keeps the change and shows the summary', async () => {
    await seedProgram(P1)
    const id = await workoutRepository.startSession(new Date())
    await workoutRepository.skipExercise({ sessionId: id, position: 1 })
    const { user, router } = renderRoute('/workout')
    expect(await heading('Knee Push-up')).toBeInTheDocument()
    await click(user, 'Too hard / pain')
    await click(user, 'Switch to easier')
    expect(await heading('Incline Push-up')).toBeInTheDocument()
    await click(user, 'End workout')
    const dialog = screen.getByRole('dialog', { name: 'End workout?' })
    expect(dialog).toHaveTextContent('Nothing is logged yet.')
    await user.click(within(dialog).getByRole('button', { name: 'End workout' }))
    expect(await heading('Workout done')).toBeInTheDocument()
    expect(path(router)).toBe('/workout/summary')
    expect(screen.getByText('No sets logged.')).toBeInTheDocument()
    expect(screen.getByText('Next time: Incline Push-up')).toBeInTheDocument()
    await click(user, 'Done')
    expect(await screen.findByText('Next workout: Workout A: Push, legs and hips')).toBeInTheDocument()
  })

  it('keeps logged sets, shows the summary, switches to Workout B and cannot reopen', async () => {
    const { user, router } = await startFromHome(P1)
    await click(user, 'Log set')
    await screen.findByRole('button', { name: 'Skip rest' })
    await click(user, 'Skip rest')
    await click(user, 'End workout')
    const dialog = screen.getByRole('dialog', { name: 'End workout?' })
    expect(dialog).toHaveTextContent("Sets you've logged are saved.")
    await user.click(within(dialog).getByRole('button', { name: 'End workout' }))
    expect(await heading('Workout done')).toBeInTheDocument()
    expect(screen.getByText('Bodyweight Squat: 9 reps')).toBeInTheDocument()

    await click(user, 'Done')
    expect(await screen.findByText('Next workout: Workout B: Push, legs and core')).toBeInTheDocument()
    expect(path(router)).toBe('/')

    // AC24: the ended session doesn't reopen.
    await router.navigate('/workout')
    expect(await screen.findByRole('button', { name: 'Start workout' })).toBeInTheDocument()
    expect(path(router)).toBe('/')
  })
})

describe('player: routing and wake lock (spec AC4, AC7)', () => {
  it('redirects /workout to onboarding without a program, and home without a workout', async () => {
    const first = renderRoute('/workout')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(first.router)).toBe('/onboarding')
    cleanup()
    await seedProgram(P1)
    const second = renderRoute('/workout')
    await screen.findByRole('button', { name: 'Start workout' })
    expect(path(second.router)).toBe('/')
  })

  it('keeps the screen awake in the player', async () => {
    const request = vi.fn(async () => ({ released: false, release: vi.fn(async () => undefined) }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
    await openWith(P1, 'A', [])
    expect(request).toHaveBeenCalledWith('screen')
  })
})

describe('player: exercise demo and thumbnails (exercise illustrations AC6, AC10–AC16)', () => {
  const demo = () => screen.queryByRole('img', { name: /^How to do / })

  it('shows the demo between the level and the target, and follows a too-hard switch (AC10, AC11)', async () => {
    const { user } = await openWith(P1, 'A', [1])
    expect(await heading('Knee Push-up')).toBeInTheDocument()
    const image = screen.getByRole('img', { name: 'How to do Knee Push-up' })
    const following = Node.DOCUMENT_POSITION_FOLLOWING
    expect(screen.getByText(/^Level \d+$/).compareDocumentPosition(image) & following).toBeTruthy()
    expect(image.compareDocumentPosition(target()) & following).toBeTruthy()

    await click(user, 'Too hard / pain')
    await user.click(screen.getByRole('button', { name: 'Switch to easier' }))
    expect(await heading('Incline Push-up')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Incline Push-up' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'How to do Knee Push-up' })).not.toBeInTheDocument()
  })

  it('shows the demo before, during and after a timed set (AC16)', async () => {
    useTimerClock()
    const { user } = await openWith(P1, 'A', [1, 2, 3, 4])
    expect(await heading('Plank')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Plank' })).toBeInTheDocument()
    await click(user, 'Start')
    expect(screen.getByRole('timer', { name: 'Time left' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Plank' })).toBeInTheDocument()
    advance(20_000)
    expect(await screen.findByText("Time's up")).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Plank' })).toBeInTheDocument()
  })

  it('shows the demo on both sides of a per-side set (AC16)', async () => {
    useTimerClock()
    const { user } = await openWith(P2, 'B', [1, 2, 3, 4, 5])
    expect(await screen.findByText('Left side')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Side Plank' })).toBeInTheDocument()
    await click(user, 'Start')
    advance(20_000)
    expect(await screen.findByText('Right side')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Side Plank' })).toBeInTheDocument()
  })

  it('starts each set screen with the demo playing (AC14)', async () => {
    const { user } = await startFromHome(P1)
    await click(user, 'Pause demo')
    expect(screen.getByRole('button', { name: 'Play demo' })).toHaveAttribute('aria-pressed', 'true')
    await click(user, 'Log set')
    await heading('Rest')
    await click(user, 'Skip rest')
    expect(await screen.findByText('Set 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pause demo' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows the up-next thumbnail on rest, and no demo on rest or the rating step (AC6, AC16)', async () => {
    const { user } = await startFromHome(P1)
    await click(user, 'Log set')
    await heading('Rest')
    const upNext = screen.getByText('Up next: Bodyweight Squat, set 2 of 2')
    expect(within(upNext).getByTestId('exercise-thumbnail')).toHaveAttribute('data-exercise', 'bodyweight_squat')
    expect(demo()).not.toBeInTheDocument()
    await click(user, 'Skip rest')
    await click(user, 'Log set')
    await heading('How did Bodyweight Squat feel?')
    expect(demo()).not.toBeInTheDocument()
    await click(user, 'Next exercise')
    await heading('Rest')
    expect(within(screen.getByText('Up next: Knee Push-up, set 1 of 2')).getByTestId('exercise-thumbnail')).toHaveAttribute(
      'data-exercise',
      'knee_push_up',
    )
  })

  it('shows no demo on the "Finish workout" step (AC16)', async () => {
    await seedProgram(P1)
    const id = await workoutRepository.startSession(new Date())
    for (const position of [1, 2, 3, 4, 5]) await workoutRepository.skipExercise({ sessionId: id, position })
    renderRoute('/workout')
    expect(await heading('Workout A: Push, legs and hips')).toBeInTheDocument()
    expect(demo()).not.toBeInTheDocument()
  })
})

describe('player: a running countdown scrolls into view (exercise illustrations AC12)', () => {
  const originalMatchMedia = window.matchMedia
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    window.matchMedia = originalMatchMedia
  })

  it('brings the timer into view when each side starts, not before', async () => {
    useTimerClock()
    const scrollIntoView = vi.fn()
    Object.assign(Element.prototype, { scrollIntoView })
    const { user } = await openWith(P2, 'B', [1, 2, 3, 4, 5])
    expect(await screen.findByText('Left side')).toBeInTheDocument()
    expect(scrollIntoView).not.toHaveBeenCalled()
    await click(user, 'Start')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
    expect(scrollIntoView.mock.contexts[0]).toContainElement(screen.getByRole('timer', { name: 'Time left' }))
    advance(20_000)
    expect(await screen.findByText('Right side')).toBeInTheDocument()
    await click(user, 'Start')
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('jumps without smooth scrolling under reduced motion', async () => {
    useTimerClock()
    stubReducedMotion(true)
    const scrollIntoView = vi.fn()
    Object.assign(Element.prototype, { scrollIntoView })
    const { user } = await openWith(P1, 'A', [1, 2, 3, 4])
    await heading('Plank')
    await click(user, 'Start')
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'instant' })
  })

  it('does not scroll again when the motion setting changes mid-countdown', async () => {
    useTimerClock()
    const media = stubReducedMotion(false)
    const scrollIntoView = vi.fn()
    Object.assign(Element.prototype, { scrollIntoView })
    const { user } = await openWith(P1, 'A', [1, 2, 3, 4])
    await heading('Plank')
    await click(user, 'Start')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    act(() => media.set(true))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('brings the timer into view again after "Restart"', async () => {
    useTimerClock()
    const scrollIntoView = vi.fn()
    Object.assign(Element.prototype, { scrollIntoView })
    const { user } = await openWith(P1, 'A', [1, 2, 3, 4])
    await heading('Plank')
    await click(user, 'Start')
    advance(20_000)
    expect(await screen.findByText("Time's up")).toBeInTheDocument()
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    await click(user, 'Restart')
    expect(screen.getByRole('timer', { name: 'Time left' })).toBeInTheDocument()
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })
})

describe('player in Hebrew (Hebrew language support spec AC9, AC10, AC12)', () => {
  it('shows the set, rest, rating and dialogs in Hebrew with Hebrew names and units', async () => {
    useTimerClock()
    await seedProgram(P1)
    const id = await workoutRepository.startSession(new Date())
    expect(id).toBeTruthy()
    setDisplayedLanguage('he')
    const { user } = renderRoute('/workout')

    expect(await heading('סקוואט במשקל גוף')).toBeInTheDocument()
    expect(screen.getByText('תרגיל 1 מתוך 5')).toBeInTheDocument()
    expect(screen.getByText('סט 1 מתוך 2')).toBeInTheDocument()
    expect(screen.getByText('רמה 2')).toBeInTheDocument()
    expect(screen.getByText('יעד')).toBeInTheDocument()
    expect(target()).toHaveTextContent('9 חזרות')
    expect(screen.getByRole('spinbutton', { name: 'חזרות שביצעת' })).toHaveValue(9)
    expect(screen.getByRole('button', { name: 'קשה מדי / כאב' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'איך עושים סקוואט במשקל גוף' })).toBeInTheDocument()
    await click(user, 'הצג דגשים')
    expect(screen.getByText(/רגליים ברוחב הכתפיים/)).toBeVisible()

    await click(user, 'רשום סט')
    expect(await heading('מנוחה')).toBeInTheDocument()
    expect(screen.getByRole('timer', { name: 'זמן שנותר' })).toHaveTextContent('60 שנ׳')
    expect(screen.getByText('הבא בתור: סקוואט במשקל גוף, סט 2 מתוך 2')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'צליל' })).toBeInTheDocument()
    await click(user, 'דלג על המנוחה')

    expect(await screen.findByText('סט 2 מתוך 2')).toBeInTheDocument()
    await click(user, 'רשום סט')
    expect(await heading('איך הרגיש סקוואט במשקל גוף?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'טוב' })).toHaveAttribute('aria-pressed', 'true')

    await click(user, 'לתרגיל הבא')
    expect(await heading('מנוחה')).toBeInTheDocument()
    await click(user, 'דלג על המנוחה')
    expect(await heading('שכיבת סמיכה על הברכיים')).toBeInTheDocument()
    await click(user, 'קשה מדי / כאב')
    const dialog = await screen.findByRole('dialog', { name: 'לעבור לגרסה קלה יותר?' })
    expect(within(dialog).getByText('הבא: שכיבת סמיכה בשיפוע.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'ביטול' })).toHaveFocus()
    await user.click(within(dialog).getByRole('button', { name: 'ביטול' }))

    await click(user, 'סיים אימון')
    expect(await screen.findByRole('dialog', { name: 'לסיים את האימון?' })).toBeInTheDocument()
    expect(screen.getByText('הסטים שרשמת נשמרו.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'המשך להתאמן' })).toBeInTheDocument()
  })
})
