// @vitest-environment happy-dom
// Mon Lucium: a ready style and an imported appearance write with the usual actions and can be taken back; the alert of a colour that does not read
// corrects it and undoes it.

import { createElement, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppearanceFile } from '@shared/appearance'
import { t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { defaultSpaceHue } from '@shared/space-creation'
import { cleanTheme, type SpaceTheme } from '@shared/theme'
import { READY_THEMES } from '@shared/theme-presets'
import { spaceReadability } from '@shared/theme-roles'
import { ContrastNote } from './ContrastNote'
import { button, click, installBridge, mount, pointerOut, pointerOver, settle, type Mounted } from './dom.test-support'
import { ImportLook, ReadyStyles, ShareLook, SpaceColors } from './LookSettings'
import { NoticeContext } from './settings-context'
import { SpaceCustomize } from './SpaceCustomize'
import { SettingsView } from './SettingsWindow'
import { ThemeEditor } from './ThemeEditor'

const ctx = { now: 1, newId: () => 'id' }
const PALE = cleanTheme({ baseColors: ['#f3c84a'], appearance: 'light' })

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  location.hash = ''
  vi.restoreAllMocks()
})

type Notice = { text: string; undo?: () => void } | null

/** A block of the page with the notice of the window recorded, and the actions it sends. */
function open(element: (snapshot: UiSnapshot) => ReactElement, own: object = {}) {
  const state = createInitialState(ctx)
  const snapshot = { state, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
  const sent: Action[] = []
  const notices: Notice[] = []
  installBridge({ dispatch: async (action: Action) => void sent.push(action), getSnapshot: async () => after(snapshot, sent), ...own })
  mounted = mount(createElement(NoticeContext.Provider, { value: (notice: Notice) => void notices.push(notice) }, element(snapshot)))
  return { snapshot, sent, notices, container: mounted.container }
}

/** The snapshot after the actions sent so far. */
const after = (snapshot: UiSnapshot, sent: readonly Action[]): UiSnapshot => ({ ...snapshot, state: sent.reduce((state, action) => reduce(state, action, ctx), snapshot.state) })

describe('the ready styles', () => {
  const update = () => undefined
  const styleCard = (container: Element, name: string): HTMLButtonElement => [...container.querySelectorAll<HTMLButtonElement>('.style-card')].find((card) => card.querySelector('.style-name')?.textContent === name)!

  it('writes the look of the style clicked, and « Annuler » of the notice writes back the one before', async () => {
    const w = open((snapshot) => createElement(ReadyStyles, { snapshot, update }))
    await click(styleCard(w.container, t('styles.night')))
    expect(w.sent).toEqual([{ type: 'settings/update', patch: { interfaceAppearance: 'dark', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' } }])
    expect(w.notices[0]!.text).toBe(t('styles.applied', { name: t('styles.night') }))
    await settle(() => w.notices[0]!.undo!())
    expect(w.sent[1]).toEqual({ type: 'settings/update', patch: { interfaceAppearance: 'auto', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' } })
    expect(w.notices.at(-1)).toBeNull()
  })

  it('does nothing for the style already in place', async () => {
    const w = open((snapshot) => createElement(ReadyStyles, { snapshot, update }))
    expect(styleCard(w.container, t('styles.default')).getAttribute('aria-pressed')).toBe('true')
    await click(styleCard(w.container, t('styles.default')))
    expect([w.sent, w.notices]).toEqual([[], []])
  })

  it('keeps the look of the moment as a style of its own', async () => {
    const patches: unknown[] = []
    const w = open((snapshot) => createElement(ReadyStyles, { snapshot, update: (patch) => void patches.push(patch) }))
    await click(styleCard(w.container, t('styles.keep')))
    expect(patches).toEqual([{ savedLook: { interfaceAppearance: 'auto', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' } }])
  })

  it('offers « Revenir à l’apparence d’avant » while the style holds, and it writes the look of before', async () => {
    const state = createInitialState(ctx)
    const sent: Action[] = []
    const base = { state, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
    installBridge({ dispatch: async (action: Action) => void sent.push(action) })
    const view = (snapshot: UiSnapshot) => createElement(ReadyStyles, { snapshot, update })
    mounted = mount(view(base))
    await click(styleCard(mounted.container, t('styles.night')))
    mounted.rerender(view(after(base, sent)))
    await click(button(mounted.container, t('styles.back')))
    expect(sent.at(-1)).toEqual({ type: 'settings/update', patch: { interfaceAppearance: 'auto', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' } })
  })

  it('leaves an accent chosen by hand since, when the notice is undone', async () => {
    const w = open((snapshot) => createElement(ReadyStyles, { snapshot, update }))
    await click(styleCard(w.container, t('styles.reading')))
    w.sent.push({ type: 'settings/update', patch: { accentColor: 'amber' } })
    await settle(() => w.notices[0]!.undo!())
    expect(w.sent.at(-1)).toEqual({ type: 'settings/update', patch: { interfaceAppearance: 'auto', sidebarRight: false, density: 'standard', shape: 'round' } })
  })
})

describe('the colours of the spaces', () => {
  it('say which one does not read, and open the panel of that space', async () => {
    const opened: unknown[] = []
    const w = open(
      (snapshot) => createElement(SpaceColors, { snapshot: { ...snapshot, state: { ...snapshot.state, spaces: snapshot.state.spaces.map((space) => ({ ...space, theme: PALE })) } } }),
      { openOverlay: (request: unknown) => void opened.push(request) }
    )
    expect(w.container.querySelector('.space-color-state')?.textContent).toContain(t('space-colors.unreadable'))
    await click(button(w.container, t('space-colors.edit')))
    expect(opened).toEqual([{ panel: 'space', spaceId: w.snapshot.state.spaces[0]!.id, focus: 'color' }])
  })

  it('reports none of the spaces whose colour Lucium gave', () => {
    let state = createInitialState(ctx)
    for (let n = 1; n <= 8; n++) state = reduce(state, { type: 'space/create', name: `S${n}`, emoji: '✨', hue: defaultSpaceHue(n) }, { now: 1, newId: () => `s${n}` })
    const w = open((snapshot) => createElement(SpaceColors, { snapshot: { ...snapshot, state } }))
    expect([...w.container.querySelectorAll('.space-color-state')].map((row) => row.classList.contains('low'))).toEqual(Array(state.spaces.length).fill(false))
  })

  it('does not open the panel of a locked space', () => {
    const w = open((snapshot) => createElement(SpaceColors, { snapshot: { ...snapshot, lock: { lockedSpaces: [snapshot.state.spaces[0]!.id] } } as unknown as UiSnapshot }))
    expect(button(w.container, t('space-colors.edit')).disabled).toBe(true)
  })
})

describe('importing an appearance', () => {
  const fileFor = (name: string): AppearanceFile => ({ look: { interfaceAppearance: 'light', accentColor: 'teal', sidebarRight: true, density: 'standard', shape: 'round' }, spaces: [{ name, theme: PALE }] })
  const sheet = () => {
    const closed = vi.fn()
    const w = open((snapshot) => createElement(ImportLook, { snapshot, picked: { name: 'x.lucium-apparence', size: 900, file: fileFor(snapshot.state.spaces[0]!.name) }, onAnother: () => undefined, onClose: closed }))
    return { ...w, closed }
  }
  const themeSent = (sent: readonly Action[]): SpaceTheme => (sent[1] as unknown as { entries: Array<{ theme: SpaceTheme }> }).entries[0]!.theme

  it('writes nothing before « Appliquer », and then the look and the corrected colour', async () => {
    const w = sheet()
    expect(w.sent).toEqual([])
    await click(button(w.container, t('import-look.apply')))
    expect(w.sent[0]).toEqual({ type: 'settings/update', patch: fileFor('').look })
    expect(spaceReadability(themeSent(w.sent)).ok).toBe(true)
    expect(w.closed).toHaveBeenCalled()
  })

  it('writes the colour of the file as it is once « Corriger à l’import » is off', async () => {
    const w = sheet()
    await click(w.container.querySelector('.import-look-fix input')!)
    await click(button(w.container, t('import-look.apply')))
    expect(themeSent(w.sent)).toEqual(PALE)
  })

  it('puts the look and the themes back with « Annuler »', async () => {
    const w = sheet()
    const before = w.snapshot.state.spaces[0]!.theme
    await click(button(w.container, t('import-look.apply')))
    const applied = after(w.snapshot, w.sent)
    await settle(() => w.notices[0]!.undo!())
    const back = after(applied, w.sent.slice(2)).state
    expect(back.spaces[0]!.theme).toEqual(before)
    expect(back.settings.accentColor).toBe('indigo')
  })

  it('says it when the request for a file fails', async () => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failure = new Error('no')
    const w = open((snapshot) => createElement(ShareLook, { snapshot }), { themeCode: () => Promise.reject(failure) })
    await click(button(w.container, t('look-share.export')))
    await settle()
    expect(w.notices).toEqual([{ text: t('theme-editor.l-action-n-a-pas-abouti') }])
    expect(warn).toHaveBeenCalledWith('[appearance] export-appearance failed:', failure)
  })
})

describe('importing an « auto » theme that does not read', () => {
  it('fixes it on the appearance Lucium will have, and says so while « Corriger à l’import » is on', async () => {
    const theme = cleanTheme({ ...PALE, appearance: 'auto' })
    const w = open((snapshot) => createElement(ImportLook, { snapshot, picked: { name: 'x', size: 900, file: { look: { interfaceAppearance: 'light', accentColor: 'teal', sidebarRight: true, density: 'standard', shape: 'round' }, spaces: [{ name: snapshot.state.spaces[0]!.name, theme }] } }, onAnother: () => undefined, onClose: () => undefined }))
    const name = w.snapshot.state.spaces[0]!.name
    expect(w.container.textContent).toContain(t('import-look.pin-light', { name }))
    await click(w.container.querySelector('.import-look-fix input')!)
    expect(w.container.textContent).toContain(t('import-look.low-light', { name }))
    await click(w.container.querySelector('.import-look-fix input')!)
    await click(button(w.container, t('import-look.apply')))
    const written = (w.sent[1] as unknown as { entries: Array<{ theme: SpaceTheme }> }).entries[0]!.theme
    expect(written.appearance).toBe('light')
    expect(spaceReadability(written).ok).toBe(true)
  })

  it('takes the appearance on screen when the file leaves Lucium on « auto »', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList)
    const theme = cleanTheme({ baseColors: ['#2a3b8f'], appearance: 'auto' })
    const w = open((snapshot) => createElement(ImportLook, { snapshot, picked: { name: 'x', size: 900, file: { look: { interfaceAppearance: 'auto', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' }, spaces: [{ name: snapshot.state.spaces[0]!.name, theme }] } }, onAnother: () => undefined, onClose: () => undefined }))
    expect(w.container.textContent).toContain(t('import-look.pin-dark', { name: w.snapshot.state.spaces[0]!.name }))
  })
})

describe('importing « auto » while Lucium is forced to the other scheme than the system', () => {
  it('judges the theme on the scheme of the system, not on the one on screen', () => {
    // Lucium forced dark on a light system.
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList)
    const theme = cleanTheme({ baseColors: ['#2a3b8f'], appearance: 'auto' })
    const w = open((snapshot) => createElement(ImportLook, { snapshot, picked: { name: 'x', size: 900, systemScheme: 'light', file: { look: { interfaceAppearance: 'auto', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' }, spaces: [{ name: snapshot.state.spaces[0]!.name, theme }] } }, onAnother: () => undefined, onClose: () => undefined }))
    expect(w.container.textContent).not.toContain(t('import-look.pin-dark', { name: w.snapshot.state.spaces[0]!.name }))
  })
})

describe('the alert of a colour that does not read', () => {
  it('corrects the colour, says so, and puts it back with « Annuler »', async () => {
    const colors: string[] = []
    installBridge({})
    const note = (theme: SpaceTheme) => createElement(ContrastNote, { theme, onFix: (hex: string) => void colors.push(hex) })
    mounted = mount(note(PALE))
    await click(button(mounted.container, t('contrast-note.fix')))
    mounted.rerender(note(cleanTheme({ ...PALE, baseColors: [colors[0]!] })))
    expect(mounted.container.querySelector('.contrast-note.succes')).not.toBeNull()
    await click(button(mounted.container, t('contrast-note.undo')))
    expect(colors[1]).toBe(PALE.baseColors[0])
  })

  it('no longer says the colour reads once the appearance of the theme has changed', async () => {
    const colors: string[] = []
    installBridge({})
    const note = (theme: SpaceTheme) => createElement(ContrastNote, { theme, onFix: (hex: string) => void colors.push(hex) })
    mounted = mount(note(PALE))
    await click(button(mounted.container, t('contrast-note.fix')))
    mounted.rerender(note(cleanTheme({ ...PALE, baseColors: [colors[0]!], appearance: 'dark' })))
    expect(mounted.container.querySelector('.contrast-note.succes')).toBeNull()
    expect(mounted.container.querySelector('.contrast-note.attention')).not.toBeNull()
  })

  const AUTO = cleanTheme({ ...PALE, appearance: 'auto' })
  /** The note over a theme that takes what the note writes, and what it wrote. */
  function live(theme: SpaceTheme, dark = false) {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: dark, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList)
    installBridge({})
    const written: Array<[string, SpaceTheme['appearance']]> = []
    let current = theme
    const note = (): ReactElement =>
      createElement(ContrastNote, {
        theme: current,
        onFix: (hex, appearance) => {
          written.push([hex, appearance])
          current = cleanTheme({ ...current, baseColors: [hex], appearance })
        }
      })
    mounted = mount(note())
    return { written, redraw: () => mounted!.rerender(note()), note: mounted.container }
  }

  it('corrects an « auto » theme for the appearance shown, fixes the theme on it and says so, and « Annuler » gives both back', async () => {
    const w = live(AUTO)
    expect(w.note.textContent).toContain(t('contrast-note.low-light', { ratio: '' }).split('(')[0])
    expect(w.note.textContent).toContain(t('contrast-note.pin-light'))
    await click(button(w.note, t('contrast-note.fix')))
    w.redraw()
    expect(w.written[0]![1]).toBe('light')
    expect(w.written[0]![0]).not.toBe(AUTO.baseColors[0])
    expect(w.note.querySelector('.contrast-note.succes')?.textContent).toContain(t('contrast-note.pinned-light'))
    await click(button(w.note, t('contrast-note.undo')))
    expect(w.written[1]).toEqual([AUTO.baseColors[0], 'auto'])
  })

  it('keeps the colour when it reads in the appearance shown, and only fixes the theme on it', async () => {
    const w = live(AUTO, true)
    expect(w.note.textContent).toContain(t('contrast-note.pin-dark'))
    await click(button(w.note, t('contrast-note.fix')))
    w.redraw()
    expect(w.written).toEqual([[AUTO.baseColors[0], 'dark']])
    expect(w.note.querySelector('.contrast-note.succes')?.textContent).toContain(t('contrast-note.kept-dark', { ratio: '' }).split(':')[0])
    await click(button(w.note, t('contrast-note.undo')))
    expect(w.written[1]).toEqual([AUTO.baseColors[0], 'auto'])
  })

  it('writes the colour and the appearance in one change from « Personnaliser l’espace » and from the theme panel', async () => {
    for (const surface of [SpaceCustomize, ThemeEditor]) {
      const state = createInitialState(ctx)
      const spaces = state.spaces.map((space) => ({ ...space, theme: AUTO }))
      const sent: Action[] = []
      installBridge({ getSnapshot: async () => ({ state: { ...state, spaces }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' }) as unknown as UiSnapshot, dispatch: async (action: Action) => void sent.push(action) })
      mounted = mount(createElement(surface, { spaceId: spaces[0]!.id }))
      await settle()
      await click(button(mounted.container, t('contrast-note.fix')))
      await settle(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
      const themes = sent.flatMap((action) => (action.type === 'space/update' && action.patch.theme ? [action.patch.theme] : []))
      expect(themes, surface.name).toHaveLength(1)
      expect(themes[0]!.appearance, surface.name).toBe('light')
      expect(themes[0]!.baseColors![0], surface.name).not.toBe(AUTO.baseColors[0])
      mounted.unmount()
      mounted = null
    }
  })

  it('says nothing over a colour that reads', () => {
    // The same pale yellow reads on the dark tint.
    mounted = mount(createElement(ContrastNote, { theme: cleanTheme({ ...PALE, appearance: 'dark' }), onFix: () => undefined }))
    expect(mounted.container.textContent).toBe('')
  })
})

describe('⌘Z in the Settings window', () => {
  it('does what « Annuler » of the notice does', async () => {
    const state = createInitialState(ctx)
    const sent: Action[] = []
    installBridge({ dispatch: async (action: Action) => void sent.push(action), getSnapshot: async () => after({ state } as unknown as UiSnapshot, sent) })
    location.hash = '#appearance'
    await new Promise((resolve) => setTimeout(resolve, 0))
    mounted = mount(createElement(SettingsView, { snapshot: { state, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot }))
    const night = [...mounted.container.querySelectorAll<HTMLButtonElement>('.style-card')].find((card) => card.textContent?.includes(t('styles.night')))!
    await click(night)
    await settle(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true, cancelable: true })))
    expect(sent.filter((action) => action.type === 'settings/update').map((action) => (action as unknown as { patch: { interfaceAppearance: string } }).patch.interfaceAppearance)).toEqual(['dark', 'auto'])
  }, 20_000)
})

describe('a ready theme under the pointer, in the theme panel', () => {
  async function panel() {
    const state = createInitialState(ctx)
    const sent: Action[] = []
    const looks: Array<string | null> = []
    installBridge({
      getSnapshot: async () => ({ state, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' }) as unknown as UiSnapshot,
      dispatch: async (action: Action) => void sent.push(action),
      themeCode: async (request: { kind: string; theme?: SpaceTheme }) => {
        if (request.kind === 'preview') looks.push(request.theme?.baseColors[0] ?? null)
        return { ok: true, message: '' }
      }
    })
    mounted = mount(createElement(ThemeEditor, { spaceId: state.spaces[0]!.id, allOpen: true }))
    await settle()
    const pills = mounted.container.querySelector('.tp-list')!
    const frame = () => settle(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    const written = () => sent.flatMap((action) => (action.type === 'space/update' && action.patch.theme ? [action.patch.theme.baseColors![0]!] : []))
    return { pill: pills.querySelectorAll('.tp-theme')[1]!, pills, frame, looks, written }
  }
  // The list shows the dark themes first.
  const SECOND = READY_THEMES.filter((entry) => entry.theme.appearance === 'dark')[1]!.theme.baseColors[0]!

  it('is looked at without being saved, and the look ends when the pointer leaves the row', async () => {
    const w = await panel()
    pointerOver(w.pill)
    await w.frame()
    expect(w.looks).toEqual([SECOND])
    pointerOut(w.pills)
    await w.frame()
    expect(w.looks).toEqual([SECOND, null])
    expect(w.written()).toEqual([])
  })

  // What smoke-themes.ts does in a real window.
  it('is looked at under the focus too, and the look ends when the focus leaves the row', async () => {
    const w = await panel()
    await settle(async () => (w.pill as HTMLElement).focus())
    expect(w.looks).toEqual([SECOND])
    await settle(async () => (w.pill as HTMLElement).blur())
    expect(w.looks).toEqual([SECOND, null])
    expect(w.written()).toEqual([])
  })

  it('stops being looked at when the panel goes', async () => {
    const w = await panel()
    pointerOver(w.pill)
    mounted!.unmount()
    mounted = null
    expect(w.looks).toEqual([SECOND, null])
    expect(w.written()).toEqual([])
  })

  it('is saved once clicked', async () => {
    const w = await panel()
    pointerOver(w.pill)
    await click(w.pill)
    pointerOut(w.pills)
    await w.frame()
    expect(w.written()).toEqual([SECOND])
    expect(w.looks.at(-1)).toBeNull()
  })
})
