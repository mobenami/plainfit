import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { emitSyncEvent } from '../sync/syncStatus'
import { useSyncEvents } from './useSyncEvents'

function Probe({ router }: { router: Parameters<typeof useSyncEvents>[0] }) {
  useSyncEvents(router)
  return null
}

describe('useSyncEvents (auth spec AC16, AC24)', () => {
  it('revalidates on a pulled change and opens onboarding when signed out elsewhere; stops on unmount', () => {
    const router = { revalidate: vi.fn(async () => {}), navigate: vi.fn(async () => {}) }
    const { unmount } = render(<Probe router={router} />)
    act(() => emitSyncEvent('changed'))
    expect(router.revalidate).toHaveBeenCalledTimes(1)
    act(() => emitSyncEvent('signed-out'))
    expect(router.navigate).toHaveBeenCalledWith('/onboarding')
    unmount()
    emitSyncEvent('changed')
    expect(router.revalidate).toHaveBeenCalledTimes(1)
  })
})
