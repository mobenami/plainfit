import { act, render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { db, LANGUAGE_ROW_KEY, untrackedDb, type WorkoutSessionRow } from '../data/db'
import * as repository from '../data/languageRepository'
import { chooseLanguage } from '../i18n/initLanguage'
import { getLanguage, setDisplayedLanguage } from '../i18n/languageStore'
import { useLanguageWiring } from './useLanguageWiring'

type Router = Parameters<typeof useLanguageWiring>[0]
type RouterState = Router['state']
type Listener = (state: RouterState) => void

/** A router double: its state and subscribers, and a way to complete or start navigations. */
function fakeRouter() {
  const listeners = new Set<Listener>()
  let key = 'initial'
  // Safe: the hook reads only location.key and navigation.state.
  const stateFor = (navigation: 'idle' | 'loading' | 'submitting') =>
    ({ location: { key }, navigation: { state: navigation } }) as unknown as RouterState
  const router = {
    revalidate: vi.fn(async () => {}),
    state: stateFor('idle'),
    subscribe: (listener: Listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  const emit = (navigation: 'idle' | 'loading' | 'submitting', nextKey = key) => {
    key = nextKey
    router.state = stateFor(navigation)
    for (const listener of listeners) listener(router.state)
  }
  // Safe: the double has the three members the hook reads.
  return { router: router as unknown as Router, revalidate: router.revalidate, emit }
}

function Probe({ router }: { router: Router }) {
  useLanguageWiring(router)
  return null
}

const activeWorkout: WorkoutSessionRow = {
  id: 'w1',
  programSlug: 'beginner_3x',
  dayCode: 'A',
  status: 'active',
  startedAt: '2026-12-10T09:00:00.000Z',
  endedAt: null,
  plan: [],
  skipped: [],
  levelChanges: [],
}

describe('useLanguageWiring (Hebrew language support plan)', () => {
  it('a language change revalidates the open route once (AC6)', () => {
    const { router, revalidate } = fakeRouter()
    const { unmount } = render(<Probe router={router} />)
    act(() => setDisplayedLanguage('he'))
    expect(revalidate).toHaveBeenCalledTimes(1)
    unmount()
    setDisplayedLanguage('en')
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it('checks for a synced choice after a completed navigation only', async () => {
    const adopt = vi.spyOn(repository, 'adoptAccountLanguage')
    const { router, emit } = fakeRouter()
    render(<Probe router={router} />)
    act(() => emit('submitting', 'initial'))
    act(() => emit('loading', 'next'))
    expect(adopt).not.toHaveBeenCalled()
    act(() => emit('idle', 'next'))
    await waitFor(() => expect(adopt).toHaveBeenCalledTimes(1))
    // The same location settling again (a revalidation) doesn't check again.
    act(() => emit('idle', 'next'))
    expect(adopt).toHaveBeenCalledTimes(1)
    vi.restoreAllMocks()
  })

  it('holds a synced choice during a workout and shows it after the navigation to the summary (AC24)', async () => {
    await repository.saveLanguage('en')
    await db.workoutSessions.put(activeWorkout)
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'he' })
    const { router, emit } = fakeRouter()
    render(<Probe router={router} />)

    act(() => emit('idle', 'workout-rest'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(getLanguage()).toBe('en')

    await db.workoutSessions.put({ ...activeWorkout, status: 'ended', endedAt: '2026-12-10T09:30:00.000Z' })
    act(() => emit('idle', 'summary'))
    await waitFor(() => expect(getLanguage()).toBe('he'))
  })

  it('a navigation after a failed save keeps the session language (AC27)', async () => {
    await repository.saveLanguage('en')
    const save = vi.spyOn(repository, 'saveLanguage').mockRejectedValue(new Error('QuotaExceededError'))
    expect(await chooseLanguage('he')).toBe('save-failed')
    save.mockRestore()
    const { router, emit } = fakeRouter()
    render(<Probe router={router} />)
    act(() => emit('idle', 'history'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(getLanguage()).toBe('he')
  })
})
