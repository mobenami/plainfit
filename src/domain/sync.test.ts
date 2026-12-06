import { describe, expect, it } from 'vitest'
import { localWins, sessionsToEnd } from './sync'

describe('localWins (AC18)', () => {
  it.each([
    ['local later', '2026-12-03T10:00:00.001Z', '2026-12-03T10:00:00.000Z', true],
    ['equal: the remote wins', '2026-12-03T10:00:00.000Z', '2026-12-03T10:00:00.000Z', false],
    ['local earlier', '2026-12-03T09:00:00.000Z', '2026-12-03T10:00:00.000Z', false],
    ['equal in another format', '2026-12-03T10:00:00.000Z', '2026-12-03T10:00:00+00:00', false],
    ['remote with microseconds, local later', '2026-12-03T10:00:01.000Z', '2026-12-03T10:00:00.123456+00:00', true],
  ])('%s', (_name, local, remote, expected) => {
    expect(localWins(local, remote)).toBe(expected)
  })
})

describe('sessionsToEnd (AC19)', () => {
  const s = (id: string, startedAt: string) => ({ id, startedAt })

  it.each([
    ['none', [], []],
    ['one', [s('a', '2026-12-03T09:00:00.000Z')], []],
    ['two: the earlier ends', [s('a', '2026-12-03T09:00:00.000Z'), s('b', '2026-12-03T10:00:00.000Z')], ['a']],
    [
      'three: all but the latest end',
      [s('c', '2026-12-03T11:00:00.000Z'), s('a', '2026-12-03T09:00:00.000Z'), s('b', '2026-12-03T10:00:00.000Z')],
      ['a', 'b'],
    ],
  ])('%s', (_name, active, expected) => {
    expect(sessionsToEnd(active).toSorted()).toEqual(expected)
  })

  it('a tie on start time keeps the same session whatever the order', () => {
    const a = s('a', '2026-12-03T09:00:00.000Z')
    const b = s('b', '2026-12-03T09:00:00.000Z')
    expect(sessionsToEnd([a, b])).toEqual(['a'])
    expect(sessionsToEnd([b, a])).toEqual(['a'])
  })
})
