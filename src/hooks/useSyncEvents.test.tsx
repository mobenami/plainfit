import { act, render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LANGUAGE_ROW_KEY, untrackedDb } from '../data/db'
import { saveLanguage } from '../data/languageRepository'
import { getLanguage } from '../i18n/languageStore'
import { emitSyncEvent } from '../sync/syncStatus'
import { fakeRouter } from '../test/fakeRouter'
import { useSyncEvents } from './useSyncEvents'

function Probe({ router }: { router: Parameters<typeof useSyncEvents>[0] }) {
  useSyncEvents(router)
  return null
}

describe('useSyncEvents (auth spec AC16, AC24)', () => {
  it('revalidates on a pulled change and opens onboarding when signed out elsewhere; stops on unmount', async () => {
    const { router, revalidate, navigate } = fakeRouter()
    const { unmount } = render(<Probe router={router} />)
    act(() => emitSyncEvent('changed'))
    await waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1))
    act(() => emitSyncEvent('signed-out'))
    expect(navigate).toHaveBeenCalledWith('/onboarding')
    unmount()
    emitSyncEvent('changed')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it("doesn't interrupt a pending navigation: the first sign-in's redirect home still lands, then reloads", async () => {
    const { router, revalidate, emit } = fakeRouter()
    render(<Probe router={router} />)
    // The email link opens /account as a page load: its loader signs in while
    // the router is still initializing.
    act(() => emit('idle', 'account-return', { initialized: false }))
    act(() => emitSyncEvent('changed'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(revalidate).not.toHaveBeenCalled()
    act(() => emit('idle', 'home'))
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it('shows a pulled language choice and leaves the reload to the language switch (Hebrew language support spec AC22)', async () => {
    await saveLanguage('en')
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'he' })
    const { router, revalidate } = fakeRouter()
    render(<Probe router={router} />)
    act(() => emitSyncEvent('changed'))
    await waitFor(() => expect(getLanguage()).toBe('he'))
    // useLanguageWiring reloads the screen on the switch; this hook doesn't reload it again.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(revalidate).not.toHaveBeenCalled()
  })

  it('still reloads when the pulled choice is adopted but is already on screen', async () => {
    // A device that never chose shows English; the account's choice is English too.
    await untrackedDb.userLanguage.put({ key: LANGUAGE_ROW_KEY, language: 'en' })
    const { router, revalidate } = fakeRouter()
    render(<Probe router={router} />)
    act(() => emitSyncEvent('changed'))
    await waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1))
    expect(getLanguage()).toBe('en')
  })
})
