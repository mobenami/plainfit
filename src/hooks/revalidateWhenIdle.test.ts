import { describe, expect, it } from 'vitest'
import { fakeRouter } from '../test/fakeRouter'
import { revalidateWhenIdle } from './revalidateWhenIdle'

describe('revalidateWhenIdle', () => {
  it('reloads at once when no navigation is pending', () => {
    const { router, revalidate } = fakeRouter()
    revalidateWhenIdle(router)
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it.each(['loading', 'submitting'] as const)('waits out a %s navigation, then reloads once', (pending) => {
    const { router, revalidate, emit } = fakeRouter()
    emit(pending, 'next')
    revalidateWhenIdle(router)
    expect(revalidate).not.toHaveBeenCalled()
    emit('loading', 'redirected')
    expect(revalidate).not.toHaveBeenCalled()
    emit('idle', 'redirected')
    expect(revalidate).toHaveBeenCalledTimes(1)
    emit('idle', 'later')
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it('waits out the first load, whose navigation reads idle before the router is initialized', () => {
    const { router, revalidate, emit } = fakeRouter()
    emit('idle', 'initial', { initialized: false })
    revalidateWhenIdle(router)
    expect(revalidate).not.toHaveBeenCalled()
    emit('idle', 'home')
    expect(revalidate).toHaveBeenCalledTimes(1)
  })

  it.each(['submitting', 'loading'] as const)(
    "waits out a fetcher that is %s (confirming an email link), so its redirect isn't dropped",
    (fetcher) => {
      const { router, revalidate, emit } = fakeRouter()
      emit('idle', 'account', { fetcher })
      revalidateWhenIdle(router)
      expect(revalidate).not.toHaveBeenCalled()
      emit('idle', 'home', { fetcher: 'idle' })
      expect(revalidate).toHaveBeenCalledTimes(1)
    },
  )
})
