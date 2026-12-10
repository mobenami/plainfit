import { act, render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LANGUAGE_ROW_KEY, untrackedDb } from '../data/db'
import { saveLanguage } from '../data/languageRepository'
import { getLanguage } from '../i18n/languageStore'
import { emitSyncEvent } from '../sync/syncStatus'
import { useSyncEvents } from './useSyncEvents'

function Probe({ router }: { router: Parameters<typeof useSyncEvents>[0] }) {
  useSyncEvents(router)
  return null
}

describe('useSyncEvents (auth spec AC16, AC24)', () => {
  it('revalidates on a pulled change and opens onboarding when signed out elsewhere; stops on unmount', async () => {
    const router = { revalidate: vi.fn(async () => {}), navigate: vi.fn(async () => {}) }
    const { unmount } = render(<Probe router={router} />)
    act(() => emitSyncEvent('changed'))
    await waitFor(() => expect(router.revalidate).toHaveBeenCalledTimes(1))
    act(() => emitSyncEvent('signed-out'))
    expect(router.navigate).toHaveBeenCalledWith('/onboarding')
    unmount()
    emitSyncEvent('changed')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(router.revalidate).toHaveBeenCalledTimes(1)
  })

  it('shows a pulled language choice and leaves the reload to the language switch (Hebrew language support spec AC22)', async () => {
    await saveLanguage('en')
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'he' })
    let languageAtRevalidate: string | null = null
    const router = {
      revalidate: vi.fn(async () => {
        languageAtRevalidate = getLanguage()
      }),
      navigate: vi.fn(async () => {}),
    }
    render(<Probe router={router} />)
    act(() => emitSyncEvent('changed'))
    await waitFor(() => expect(getLanguage()).toBe('he'))
    // useLanguageWiring reloads the screen on the switch; this hook doesn't reload it again.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(router.revalidate).not.toHaveBeenCalled()
    expect(languageAtRevalidate).toBeNull()
  })
})
