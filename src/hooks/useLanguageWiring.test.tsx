import { act, render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { db, LANGUAGE_ROW_KEY, untrackedDb, type WorkoutSessionRow } from '../data/db'
import * as repository from '../data/languageRepository'
import { chooseLanguage } from '../i18n/initLanguage'
import { getLanguage, setDisplayedLanguage } from '../i18n/languageStore'
import { fakeRouter } from '../test/fakeRouter'
import { useLanguageWiring } from './useLanguageWiring'

type Router = Parameters<typeof useLanguageWiring>[0]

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

  it('a language change during a navigation reloads the route it lands on, after it lands', () => {
    const { router, revalidate, emit } = fakeRouter()
    render(<Probe router={router} />)
    act(() => emit('loading', 'next'))
    act(() => setDisplayedLanguage('he'))
    expect(revalidate).not.toHaveBeenCalled()
    act(() => emit('idle', 'next'))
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
