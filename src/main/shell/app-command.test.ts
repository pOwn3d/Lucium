import { describe, expect, it, vi } from 'vitest'
import { followAppCommands } from './app-command'

describe('the side buttons of the mouse (app-command)', () => {
  it('go back and forward, and leave the other commands alone', () => {
    let hear: (event: unknown, command: string) => void = () => {}
    const nav = vi.fn()
    followAppCommands({ on: (_event, listener) => (hear = listener) }, nav)
    hear({}, 'browser-backward')
    hear({}, 'browser-forward')
    hear({}, 'volume-up')
    expect(nav.mock.calls).toEqual([['back'], ['forward']])
  })
})
