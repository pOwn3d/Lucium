// The keys of a mini window, the clashes of Settings › Shortcuts and the ⌃Tab switcher away from macOS: Ctrl is the command key there, and the
// defaults are not all those of macOS (shared/platform.ts).

import { describe, expect, it } from 'vitest'
import { devToolsRequestForKey } from './devtools-request'
import { acceleratorMatches, effectiveAccelerator, findConflicts, heldModifiers, FIXED_SHORTCUTS } from './keybindings'
import { littleKeyCommand, type KeyInput } from './little-bar'
import { assignShortcut, conflictNote, conflictPartners, settleConflicts, takenNote } from './shortcut-view'
import { decideCycleKey, type CycleKey, type CycleKeyContext } from './tab-cycle'

const OTHERS = ['win32', 'linux'] as const
const key = (k: string, mods: Partial<KeyInput> = {}): KeyInput => ({ key: k, meta: false, shift: false, alt: false, control: false, ...mods })

describe.each(OTHERS)('the keys of a mini window on %s', (platform) => {
  it('reads Ctrl+O, Ctrl+Shift+C, Ctrl+R, Ctrl+[ and Ctrl+]', () => {
    expect(littleKeyCommand(key('o', { control: true }), undefined, platform)).toBe('open-in-main')
    expect(littleKeyCommand(key('C', { control: true, shift: true }), undefined, platform)).toBe('copy-url')
    expect(littleKeyCommand(key('r', { control: true }), undefined, platform)).toBe('reload')
    expect(littleKeyCommand(key('[', { control: true }), undefined, platform)).toBe('back')
    expect(littleKeyCommand(key(']', { control: true }), undefined, platform)).toBe('forward')
  })

  it('leaves the Windows or Super key to the system, with Ctrl or without it', () => {
    expect(littleKeyCommand(key('r', { meta: true }), undefined, platform)).toBeNull()
    expect(littleKeyCommand(key('r', { meta: true, control: true }), undefined, platform)).toBeNull()
    expect(littleKeyCommand(key('r'), undefined, platform)).toBeNull()
  })

  it('follows a shortcut recorded there', () => {
    expect(littleKeyCommand(key('j', { control: true }), { reload: 'CmdOrCtrl+J' }, platform)).toBe('reload')
    expect(littleKeyCommand(key('r', { control: true }), { reload: 'CmdOrCtrl+J' }, platform)).toBeNull()
  })

  it('opens the developer tools with Ctrl', () => {
    const devTools = effectiveAccelerator('devTools', undefined, platform)!
    const mods = { control: true, alt: devTools.includes('Alt'), shift: devTools.includes('Shift') }
    expect(devToolsRequestForKey(key('I', { ...mods, code: 'KeyI' }), undefined, platform)).toBe('tools')
    expect(devToolsRequestForKey(key('k', { control: true, shift: true }), { jsConsole: 'CmdOrCtrl+Shift+K' }, platform)).toBe('console')
    expect(devToolsRequestForKey(key('k', { meta: true, shift: true }), { jsConsole: 'CmdOrCtrl+Shift+K' }, platform)).toBeNull()
    expect(devToolsRequestForKey(key('F12'), undefined, platform)).toBe('tools')
  })
})

describe('the keys of a mini window on macOS', () => {
  it('stay those of Command: Ctrl+R is not ⌘R', () => {
    expect(littleKeyCommand(key('r', { meta: true }), undefined, 'darwin')).toBe('reload')
    expect(littleKeyCommand(key('r', { control: true }), undefined, 'darwin')).toBeNull()
    expect(littleKeyCommand(key('o', { control: true }), undefined, 'darwin')).toBeNull()
  })
})

describe.each(OTHERS)('the clashes on %s', (platform) => {
  it('has none among the defaults', () => {
    expect(findConflicts({}, platform)).toEqual({})
  })

  it('finds a shortcut given to a command that is the default of another there only', () => {
    // Space 1 is ⌃1 on macOS and Alt+1 elsewhere.
    const bindings = { muteTab: 'Alt+1' }
    expect(findConflicts(bindings)).toEqual({})
    expect(findConflicts(bindings, platform)).toEqual({ 'Alt+1': ['space1', 'muteTab'] })
    expect(conflictPartners('muteTab', bindings, platform)).toEqual(['space1'])
    expect(conflictNote('muteTab', bindings, platform)).toBeDefined()
    expect(settleConflicts(bindings, platform)?.bindings).toEqual({ muteTab: 'Alt+1', space1: '' })
    expect(assignShortcut('muteTab', 'Alt+1', {}, [], platform)).toMatchObject({ kind: 'saved', clash: expect.any(String) })
  })

  it('makes no clash of a default of macOS that is not one there', () => {
    // « Ajouter une vue scindée » is ⌃⇧= on macOS and has no shortcut elsewhere.
    expect(findConflicts({ muteTab: 'Ctrl+Shift+=' })).not.toEqual({})
    expect(findConflicts({ muteTab: 'Ctrl+Shift+=' }, platform)).toEqual({})
  })

  it('reads Ctrl and CmdOrCtrl as one press', () => {
    expect(findConflicts({ muteTab: 'Ctrl+T' }, platform)).toEqual({ 'CmdOrCtrl+T': ['newTab', 'muteTab'] })
    expect(conflictPartners('muteTab', { muteTab: 'Ctrl+T' }, platform)).toEqual(['newTab'])
  })

  it('refuses the shortcut an extension writes with Ctrl, and says so under a row that has it', () => {
    const taken = [...FIXED_SHORTCUTS, { accelerator: 'Ctrl+Shift+Y', label: 'Une extension' }]
    expect(assignShortcut('muteTab', 'CmdOrCtrl+Shift+Y', {}, taken, platform)).toMatchObject({ kind: 'refused' })
    expect(takenNote('muteTab', { muteTab: 'CmdOrCtrl+Shift+Y' }, taken, platform)).toBeDefined()
  })
})

describe.each(OTHERS)('a mini window shortcut written with Ctrl, on %s', (platform) => {
  it('answers to its press', () => {
    const press: KeyInput = { key: 'k', meta: false, shift: true, alt: false, control: true }
    expect(littleKeyCommand(press, { reload: 'Ctrl+Shift+K' }, platform)).toBe('reload')
  })
})

describe('the clashes on one system only', () => {
  it('counts the defaults of Linux', () => {
    expect(findConflicts({ muteTab: 'CmdOrCtrl+PageDown' }, 'linux')).toEqual({ 'CmdOrCtrl+PageDown': ['nextTab', 'muteTab'] })
    expect(findConflicts({ muteTab: 'CmdOrCtrl+PageDown' }, 'win32')).toEqual({})
  })

  it('counts the defaults of Windows', () => {
    expect(findConflicts({ muteTab: 'CmdOrCtrl+Alt+Shift+N' }, 'win32')).toEqual({ 'CmdOrCtrl+Alt+Shift+N': ['newLittleArc', 'muteTab'] })
    expect(findConflicts({ muteTab: 'CmdOrCtrl+Alt+Shift+N' }, 'linux')).toEqual({})
  })
})

describe.each(OTHERS)('the switcher of recent tabs on %s', (platform) => {
  const ctrlTab = { code: 'Tab', key: 'Tab', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false }

  it('recognises Ctrl+Tab, as it is by default and as it is recorded there', () => {
    expect(acceleratorMatches('Ctrl+Tab', ctrlTab, undefined, platform)).toBe(true)
    expect(acceleratorMatches('CmdOrCtrl+Tab', ctrlTab, undefined, platform)).toBe(true)
    expect(acceleratorMatches('CmdOrCtrl+Tab', { ...ctrlTab, ctrlKey: false, metaKey: true }, undefined, platform)).toBe(false)
  })

  it('stays open while Ctrl is held', () => {
    expect(heldModifiers('CmdOrCtrl+Tab', platform)).toEqual(['control'])
    expect(heldModifiers('Ctrl+Tab', platform)).toEqual(['control'])
  })

  it('starts on a shortcut recorded there', () => {
    const context: CycleKeyContext = { enabled: true, holding: null, otherPanelOpen: false, forward: 'CmdOrCtrl+Tab', back: undefined, platform }
    const pressed: CycleKey = { type: 'keyDown', code: 'Tab', key: 'Tab', meta: false, control: true, alt: false, shift: false, isAutoRepeat: false }
    expect(decideCycleKey(context, pressed)).toEqual({ kind: 'start', direction: 1, accelerator: 'CmdOrCtrl+Tab' })
  })
})

describe('the switcher of recent tabs on macOS', () => {
  it('keeps Command and Control apart', () => {
    const ctrlTab = { code: 'Tab', key: 'Tab', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false }
    expect(acceleratorMatches('CmdOrCtrl+Tab', ctrlTab, undefined, 'darwin')).toBe(false)
    expect(heldModifiers('CmdOrCtrl+Tab', 'darwin')).toEqual(['meta'])
  })
})
