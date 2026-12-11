// What the lock hides of the windows of the extensions (extension-window-lock.ts), and when the engine is told to look again.

import { describe, expect, it, vi } from 'vitest'
import { installExtensionWindowLock } from './extension-window-lock'

function installed(locked: { app?: boolean; spaces?: string[] } = {}) {
  let state = {
    settings: { lockEnabled: true },
    spaces: [
      { id: 'work', profileId: 'work' },
      { id: 'home', profileId: 'shared' },
      { id: 'watch', profileId: 'shared' }
    ]
  }
  const listeners = new Set<() => void>()
  let hidden: (profileId: string, windowId?: number) => boolean = () => false
  const close = vi.fn()
  installExtensionWindowLock({
    engine: { setExtensionWindowLock: (given) => void (hidden = given), closeLockedExtensionWindows: close },
    lock: {
      isAppLocked: () => locked.app === true,
      isSpaceLocked: (id) => (locked.spaces ?? []).includes(id)
    },
    store: {
      get: () => state,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      }
    } as never,
    // The window 1 shows a locked space, the window 2 an open one.
    windowManager: { list: () => [1, 2].map((id) => ({ win: { id }, browser: { isShownSpaceLocked: () => id === 1 } })) as never }
  })
  const change = (spaces: typeof state.spaces): void => {
    state = { ...state, spaces }
    for (const listener of [...listeners]) listener()
  }
  return { hidden: (profileId: string, windowId?: number) => hidden(profileId, windowId), close, change, spaces: () => state.spaces }
}

describe('the windows of the extensions the lock hides', () => {
  it('are all of them while the application is locked', () => {
    expect(installed({ app: true }).hidden('work')).toBe(true)
  })

  it('are those of a profile whose every space is locked, and not of one an open space shares', () => {
    const { hidden } = installed({ spaces: ['work', 'home'] })
    expect(hidden('work')).toBe(true)
    expect(hidden('shared')).toBe(false)
    expect(hidden('no-space-has-it')).toBe(false)
  })

  it('are also a popup that hangs from a window showing a locked space', () => {
    const { hidden } = installed({ spaces: ['home'] })
    expect(hidden('shared', 1)).toBe(true)
    expect(hidden('shared', 2)).toBe(false)
  })

  it('are looked for again when a space leaves a profile, and not for another change', () => {
    const { close, change, spaces } = installed()
    change([...spaces()])
    expect(close).not.toHaveBeenCalled()
    change(spaces().filter((space) => space.id !== 'watch'))
    expect(close).toHaveBeenCalledTimes(1)
  })
})
