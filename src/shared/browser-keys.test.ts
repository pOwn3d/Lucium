// The keys of the other browsers where the Command key does not exist (audit of 27 December 2026: UX-07, UX-08, UX-09, UX-27).

import { describe, expect, it } from 'vitest'
import { COMMANDS, FIXED_SHORTCUTS, effectiveAccelerator, keepWindowsShortcut, secondAccelerator, takenBy } from './keybindings'
import { NON_MAC_SECONDS } from './platform'

describe.each(['win32', 'linux'] as const)('the shortcuts of the browsers on %s', (system) => {
  it('answers to Alt+arrows, Ctrl+H, Ctrl+J, Ctrl+Shift+Delete and Ctrl+Shift+I', () => {
    const own = (id: string) => effectiveAccelerator(id, undefined, system)
    expect([own('back'), own('forward'), own('history'), own('downloads'), own('clearEverything'), own('devTools')]).toEqual([
      'Alt+Left', 'Alt+Right', 'CmdOrCtrl+H', 'CmdOrCtrl+J', 'CmdOrCtrl+Shift+Delete', 'CmdOrCtrl+Shift+I'
    ])
    expect(own('jumpToSelection')).toBeUndefined()
  })

  it('has the second presses F5, Alt+D and the former defaults', () => {
    const second = (id: string) => secondAccelerator(id, undefined, system)
    expect([second('reload'), second('openLocation'), second('back'), second('forward'), second('downloads')]).toEqual(['F5', 'Alt+D', 'CmdOrCtrl+[', 'CmdOrCtrl+]', 'CmdOrCtrl+Shift+J'])
    expect(Object.keys(NON_MAC_SECONDS).filter((id) => !COMMANDS.some((c) => c.id === id))).toEqual([])
    // A command switched off keeps no second press, and a press the person gave away is theirs.
    expect(secondAccelerator('reload', { reload: '' }, system)).toBeUndefined()
    expect(secondAccelerator('reload', { print: 'F5' }, system)).toBeUndefined()
  })
})

describe('Ctrl+Page keys for the tabs', () => {
  it('is a second press on Windows, and already the first one on Linux', () => {
    expect(secondAccelerator('nextTab', undefined, 'win32')).toBe('CmdOrCtrl+PageDown')
    expect(secondAccelerator('previousTab', undefined, 'win32')).toBe('CmdOrCtrl+PageUp')
    expect(secondAccelerator('nextTab', undefined, 'linux')).toBeUndefined()
  })
})

describe('what the menus of a system hold and no command may take', () => {
  it('is Ctrl+Y (Redo) on Windows, not Ctrl+H (« Masquer » is macOS only)', () => {
    expect(takenBy('CmdOrCtrl+Y', FIXED_SHORTCUTS, 'win32')).toBeDefined()
    expect(takenBy('CmdOrCtrl+Y', FIXED_SHORTCUTS, 'linux')).toBeUndefined()
    expect(takenBy('CmdOrCtrl+H', FIXED_SHORTCUTS, 'win32')).toBeUndefined()
    expect(takenBy('CmdOrCtrl+H', FIXED_SHORTCUTS, 'darwin')).toBeDefined()
  })

  it('quits keeping the windows with Shift added on Windows, where Ctrl+Alt+Q is AltGr+Q', () => {
    expect(keepWindowsShortcut('win32')).toBe('CmdOrCtrl+Alt+Shift+Q')
    expect(keepWindowsShortcut('darwin')).toBe('CmdOrCtrl+Alt+Q')
    expect(keepWindowsShortcut('linux')).toBe('CmdOrCtrl+Alt+Q')
    expect(takenBy('CmdOrCtrl+Alt+Shift+Q', FIXED_SHORTCUTS, 'win32')).toBeDefined()
  })
})
