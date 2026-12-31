// @vitest-environment happy-dom
// The « Privé » mode of the command bar and ⇧⌘↩ (Ctrl+Shift+Enter on Windows and Linux): the real bar mounted, its button and its keys, and what it
// asks of the main process. The main process's own refusal: src/main/shell/private-submit.test.ts.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import type { HistoryEntry, Settings, SidebarState } from '@shared/model'
import { activeProfileId } from '@shared/profiles'
import { createInitialState, reduce } from '@shared/sidebar'
import { CommandBar } from './CommandBar'
import { click, installBridge, mount, settle, type, type Mounted } from './dom.test-support'

const PLATFORMS = ['darwin', 'win32', 'linux'] as const
type Platform = (typeof PLATFORMS)[number]
/** What the line of the search of « chat noir » opens (the default engine). */
const SEARCH = 'https://duckduckgo.com/?q=chat%20noir'
const PAGES: HistoryEntry[] = [{ url: 'https://docs.test/guide', title: 'Guide', lastVisitAt: 1, visitCount: 3 }]

let mounted: Mounted | null = null
let submitUrl: ReturnType<typeof vi.fn>
let dispatch: ReturnType<typeof vi.fn>
let suggest: ReturnType<typeof vi.fn>
let omniboxInput: ReturnType<typeof vi.fn>

interface Shown {
  platform?: Platform
  settings?: Partial<Settings>
  privateWindow?: boolean
  mode?: 'new' | 'current' | 'split'
  initial?: string
  /** Parts of the state the test needs (open tabs, archive, sessions). */
  more?: Partial<SidebarState>
  pages?: HistoryEntry[]
  extensions?: UiSnapshot['extensions']
}

async function bar({ platform = 'darwin', settings = {}, privateWindow = false, mode = 'new', initial = '', more = {}, pages = PAGES, extensions = [] }: Shown = {}): Promise<HTMLElement> {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const shown = { ...state, ...more, bookmarks: [{ id: 'b1', url: 'https://marque.test/', title: 'Marque', tags: [], addedAt: 1 }], settings: { ...state.settings, language: 'fr' as const, privateTabs: true, bookmarkManager: true, searchSuggestions: true, ...settings } }
  const snapshot = { state: shown, runtime: { tabs: {} }, extensions, downloads: [], windows: [], platform, private: privateWindow } as unknown as UiSnapshot
  const own: Partial<LuciumApi> = { getSnapshot: async () => snapshot, searchHistory: (async () => pages) as never, submitUrl: submitUrl as never, dispatch: dispatch as never, suggest: suggest as never, omniboxInput: omniboxInput as never, omniboxCancel: () => {} }
  installBridge(own)
  mounted = mount(createElement(CommandBar, { mode, initial }))
  await settle()
  return mounted.container
}

const field = (c: Element): HTMLInputElement => c.querySelector<HTMLInputElement>('input[role="combobox"]')!
const privateButton = (c: Element): HTMLButtonElement | null => c.querySelector<HTMLButtonElement>('button.cb-private')
/** The mode entered by its command, which its name finds (the other way in is the button « Privé »). */
const enter = async (c: Element): Promise<void> => {
  // Part of the name, so that the search line of the words typed is not taken for the command.
  await write(c, 'mode priv')
  const row = [...c.querySelectorAll('li[role="option"]')].find((li) => li.querySelector('.label')?.textContent === t('cmd.mode-prive-dans-la-barre'))!
  await settle(() => void act(() => void row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))))
  // What the typing of the name itself asked for (the suggestions, the note that they were asked) is not the test's.
  suggest.mockClear()
  omniboxInput.mockClear()
  dispatch.mockClear()
}
const said = (c: Element): string => c.querySelector('.cb-private-said')?.textContent ?? ''
const write = async (c: Element, text: string): Promise<void> => {
  type(field(c), text)
  await settle(() => new Promise((resolve) => setTimeout(resolve, 250)))
}
const key = async (c: Element, name: string, modifiers: KeyboardEventInit = {}): Promise<void> => {
  await settle(() => void act(() => void field(c).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...modifiers }))))
}
/** ⇧⌘↩ on macOS, Ctrl+Shift+Enter elsewhere. */
const shiftCommand = (platform: Platform): KeyboardEventInit => ({ shiftKey: true, ...(platform === 'darwin' ? { metaKey: true } : { ctrlKey: true }) })
const used = (): unknown[] => dispatch.mock.calls.map((call) => call[0] as { type: string }).filter((action) => action.type === 'commandbar/used')

beforeEach(() => {
  setLanguage('fr')
  submitUrl = vi.fn()
  dispatch = vi.fn(async () => undefined)
  suggest = vi.fn(async () => [])
  omniboxInput = vi.fn(async () => ({ suggestions: [] }))
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('where « Privé » and ⇧⌘↩ exist', () => {
  it('has the button and the command of the mode in a normal window with private tabs allowed, and nowhere else', async () => {
    const offered = (c: Element): boolean => [...c.querySelectorAll('li[role="option"] .label')].some((label) => label.textContent === t('cmd.mode-prive-dans-la-barre'))
    const normal = await bar()
    expect(privateButton(normal)?.textContent).toBe('Privé')
    expect(privateButton(normal)?.getAttribute('aria-pressed')).toBe('false')
    await write(normal, 'mode priv')
    expect(offered(normal)).toBe(true)
    for (const shown of [{ settings: { privateTabs: false } }, { privateWindow: true }, { mode: 'split' as const }]) {
      mounted?.unmount()
      const c = await bar(shown)
      expect(privateButton(c), JSON.stringify(shown)).toBeNull()
      await write(c, 'mode priv')
      expect(offered(c), JSON.stringify(shown)).toBe(false)
      expect(c.textContent, JSON.stringify(shown)).not.toContain('⇧⌘↵')
    }
  })

  it('leaves ⇧⌘↩ as it was where private tabs are off', async () => {
    const c = await bar({ settings: { privateTabs: false } })
    await write(c, 'chat noir')
    await key(c, 'Enter', shiftCommand('darwin'))
    expect(submitUrl.mock.calls).toEqual([['chat noir', 'new', true]])
  })
})

describe.each(PLATFORMS)('⇧⌘↩ on %s', (platform) => {
  it('opens the selected line in a private tab, without switching the mode on nor keeping the choice', async () => {
    const c = await bar({ platform })
    await write(c, 'https://exemple.org/a')
    await key(c, 'Enter', shiftCommand(platform))
    expect(submitUrl.mock.calls).toEqual([['https://exemple.org/a', 'new', false, true]])
    expect(used()).toEqual([])
    expect(privateButton(c)?.getAttribute('aria-pressed')).toBe('false')
  })

  it('is written in the tooltip of the button « Privé » as this system writes it (the foot says three reminders at most)', async () => {
    const c = await bar({ platform })
    expect(privateButton(c)?.getAttribute('title')).toContain(platform === 'darwin' ? '⇧⌘↵' : 'Ctrl+Maj+Entrée')
  })

  it('opens nothing on a line with no page, and says so', async () => {
    const c = await bar({ platform })
    await write(c, '>')
    await key(c, 'Enter', shiftCommand(platform))
    expect(submitUrl).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
    expect(c.querySelector('.cb-refused')?.textContent).toBe(t('cmd.prive-ligne-impossible'))
  })
})

describe('⌥↵, a private window on the line', () => {
  it('asks for it on an address of the web, and not on words to search', async () => {
    const newPrivateWindow = vi.fn(async () => undefined)
    const c = await bar()
    ;(window as unknown as { lucium: Record<string, unknown> }).lucium['newPrivateWindow'] = newPrivateWindow
    await write(c, 'chat noir')
    await key(c, 'Enter', { altKey: true })
    expect(newPrivateWindow).not.toHaveBeenCalled()
    await write(c, 'exemple.org')
    await key(c, 'Enter', { altKey: true })
    expect(newPrivateWindow).toHaveBeenCalledWith('https://exemple.org')
  })
})

/** A state whose tab on screen is private (what the address of that tab opens the bar over). */
function overPrivateTab(): Partial<SidebarState> {
  let n = 0
  const ctx = { now: 1, newId: () => `p${++n}` }
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://secret.test/', private: true }, ctx)
  return { spaces: state.spaces, activeSpaceId: state.activeSpaceId, activeTabBySpace: state.activeTabBySpace, tabs: state.tabs }
}

describe('the bar opened from the address of a private tab', () => {
  it('shows « Privé » pressed and says why, as the tab is private whatever was asked', async () => {
    const c = await bar({ mode: 'current', initial: 'secret.test', more: overPrivateTab() })
    const button = privateButton(c)!
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.title).toBe(t('cmd.prive-onglet'))
  })

  it('leaves the bar as it was: the button does nothing, ↩ still goes to the tab on screen and the ordinary lines stay', async () => {
    const c = await bar({ mode: 'current', initial: 'secret.test', more: overPrivateTab() })
    await click(privateButton(c)!)
    expect(privateButton(c)?.getAttribute('aria-pressed')).toBe('true')
    expect(c.querySelector('.cb-strip-private')).toBeNull()
    expect(said(c)).toBe('')
    await key(c, 'Enter')
    expect(submitUrl).toHaveBeenCalledWith('https://secret.test', 'current')
  })

  it('does not press the button over an ordinary tab, nor for a new tab opened over a private one', async () => {
    expect(privateButton(await bar({ mode: 'current', initial: 'docs.test' }))?.getAttribute('aria-pressed')).toBe('false')
    mounted?.unmount()
    expect(privateButton(await bar({ mode: 'new', more: overPrivateTab() }))?.getAttribute('aria-pressed')).toBe('false')
  })
})

describe('the mode « Privé »', () => {
  const on = enter

  it('says it is on: strip, pressed button, name of the field, announcement; the focus is in the field', async () => {
    const c = await bar()
    await on(c)
    expect(privateButton(c)?.getAttribute('aria-pressed')).toBe('true')
    expect(c.querySelector('.cb-strip-private')?.textContent).toContain(t('toolbar.onglet-prive-rien-n-est-enregistre'))
    expect(field(c).getAttribute('aria-label')).toBe(t('cmd.prive-champ'))
    expect(said(c)).toBe(t('cmd.prive-active'))
    expect(document.activeElement).toBe(field(c))
  })

  it('is entered by the button of a bar opened over an ordinary tab, before anything is typed', async () => {
    const c = await bar({ mode: 'current', more: withOpenTab('https://cible.test/') })
    await click(privateButton(c)!)
    expect(privateButton(c)?.getAttribute('aria-pressed')).toBe('true')
    expect(c.querySelector('.cb-strip-private')).not.toBeNull()
    await write(c, 'https://exemple.org/a')
    await key(c, 'Enter')
    expect(submitUrl.mock.calls).toEqual([['https://exemple.org/a', 'current', false, true]])
  })

  it('opens the address or the words typed in a private tab with ↩, ⇧↩ and the main key with ↩, whatever the bar was opened for', async () => {
    const c = await bar({ mode: 'current' })
    await on(c)
    await write(c, 'chat noir')
    await key(c, 'Enter')
    await key(c, 'Enter', { shiftKey: true })
    await key(c, 'Enter', { metaKey: true })
    expect(submitUrl.mock.calls).toEqual([[SEARCH, 'current', false, true], ['chat noir', 'current', true, true], [SEARCH, 'current', false, true]])
    expect(used()).toEqual([])
  })

  it('opens a page of the history and a bookmark privately, and keeps nothing of the choice', async () => {
    for (const [typed, url] of [['^ guide', 'https://docs.test/guide'], ['* marque', 'https://marque.test/']] as const) {
      mounted?.unmount()
      submitUrl.mockClear()
      const c = await bar()
      await on(c)
      await write(c, typed)
      await key(c, 'Enter')
      expect(submitUrl.mock.calls, typed).toEqual([[url, 'new', false, true]])
    }
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('asks the search engine nothing while it is on', async () => {
    const c = await bar()
    await write(c, 'avant')
    expect(suggest.mock.calls).toEqual([['avant']])
    await on(c)
    await write(c, 'secret')
    expect(suggest).not.toHaveBeenCalled()
  })

  it('is left by the button, the cross of the strip and ⌫ on the empty field, and ordinary again', async () => {
    const c = await bar()
    for (const leave of [() => click(privateButton(c)!), () => click(c.querySelector('.cb-strip-private .cb-strip-close')!), () => key(c, 'Backspace')]) {
      await on(c)
      await leave()
      expect(privateButton(c)?.getAttribute('aria-pressed')).toBe('false')
      expect(c.querySelector('.cb-strip-private')).toBeNull()
      expect(said(c)).toBe(t('cmd.prive-desactive'))
    }
    await write(c, 'chat noir')
    await key(c, 'Enter')
    expect(submitUrl.mock.calls).toEqual([[SEARCH, 'new']])
  })
})

/** A state with one tab open at `url`, not the one on screen. */
function withOpenTab(url: string): Partial<SidebarState> {
  let n = 0
  const ctx = { now: 1, newId: () => `t${++n}` }
  let state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://zzz.test/' }, ctx)
  const id = state.tabs[0]!.id
  state = reduce(state, { type: 'tab/open', url: 'https://autre.test/' }, ctx)
  return { spaces: state.spaces, activeSpaceId: state.activeSpaceId, activeTabBySpace: state.activeTabBySpace, tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, url, title: 'Cible' } : tab)) }
}
const sent = (): string[] => dispatch.mock.calls.map((call) => (call[0] as { type: string }).type)

describe('the privacy guards of the mode', () => {
  const on = enter

  it('opens privately what is typed when no line is there to be picked', async () => {
    // Narrowed to the history, with no page of it found: ↩ takes the words themselves.
    const c = await bar({ pages: [] })
    await on(c)
    await write(c, '^ introuvable')
    expect(c.querySelectorAll('[role="option"]')).toHaveLength(0)
    await key(c, 'Enter')
    expect(submitUrl.mock.calls).toEqual([['^ introuvable', 'new', false, true]])
  })

  it('does not list a saved session, whose pages would open in ordinary tabs', async () => {
    const sessions = [{ id: 's1', name: 'Chantier', createdAt: 1, tabs: [{ url: 'https://s.test/', title: 'S' }] }]
    const c = await bar({ more: { sessions } as never, settings: { sessions: true } as never })
    await write(c, 'Chantier')
    const listed = (): string => c.querySelector('#cb-results')?.textContent ?? ''
    expect(listed()).toContain('Restaurer la session Chantier')
    const before = c.querySelectorAll('[role="option"]').length
    await on(c)
    await write(c, 'Chantier')
    expect(c.querySelectorAll('[role="option"]').length).toBeLessThan(before)
    expect(listed()).not.toContain('Restaurer la session Chantier')
  })

  it('goes to an open tab with ↩, opening nothing and keeping nothing of the choice', async () => {
    const c = await bar({ more: withOpenTab('https://cible.test/') })
    await on(c)
    await write(c, '@ cible')
    await key(c, 'Enter')
    expect(submitUrl).not.toHaveBeenCalled()
    expect(sent()).toEqual(['tab/select'])
  })

  const NOT_WEB = ['view-source:https://secretsite.test/', `chrome-extension://${'a'.repeat(32)}/o.html?k=1`, 'lucium-ui://extensions/']

  it.each(NOT_WEB)('refuses the open tab at %s with ⇧⌘↩, and with the main key with ↩ in the mode', async (url) => {
    for (const mode of [false, true]) {
      mounted?.unmount()
      const c = await bar({ more: withOpenTab(url) })
      if (mode) await on(c)
      await write(c, '@ cible')
      await key(c, 'Enter', mode ? { metaKey: true } : shiftCommand('darwin'))
      expect(submitUrl).not.toHaveBeenCalled()
      expect(dispatch).not.toHaveBeenCalled()
      expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
    }
  })

  it('refuses an archived page that is no web page, with ↩ and the main key with ↩: it is not restored in an ordinary tab', async () => {
    const archive = [{ id: 'a1', url: 'view-source:https://secretsite.test/', title: 'Source', spaceId: 'id', archivedAt: 1 }]
    const c = await bar({ more: { archive } as never })
    await on(c)
    await write(c, 'Source')
    const options = [...c.querySelectorAll('[role="option"]')]
    const index = options.findIndex((option) => option.textContent?.includes('Archivé'))
    expect(index).toBeGreaterThanOrEqual(0)
    // The rows act on mousedown.
    await settle(() => void act(() => void options[index]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))))
    expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
    for (let i = 0; i < index; i++) await key(c, 'ArrowDown')
    await key(c, 'Enter')
    await key(c, 'Enter', { metaKey: true })
    expect(submitUrl).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
  })

  const PREFIXED = ['^ view-source:https://secretsite.test/?k=1', '* lucium-ui://extensions/', '^view-source:https://secretsite.test/', '@history view-source:https://secretsite.test/']

  it.each(PREFIXED)('refuses %s, an address behind the prefix of a genre, with ↩, ⇧↩ and ⇧⌘↩', async (text) => {
    for (const modifiers of [{}, { shiftKey: true }, shiftCommand('darwin')]) {
      mounted?.unmount()
      const c = await bar({ pages: [] })
      await on(c)
      await write(c, text)
      await key(c, 'Enter', modifiers)
      expect(submitUrl, JSON.stringify(modifiers)).not.toHaveBeenCalled()
      expect(dispatch).not.toHaveBeenCalled()
    }
  })

  it('says why an address behind a prefix does not open', async () => {
    const c = await bar({ pages: [] })
    await on(c)
    await write(c, '^ view-source:https://secretsite.test/?k=1')
    await key(c, 'Enter')
    expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
  })

  it('refuses a typed address that is no web page rather than searching for it', async () => {
    const c = await bar()
    await on(c)
    await write(c, 'view-source:https://secretsite.test/')
    await key(c, 'Enter')
    expect(submitUrl).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
  })
})

// The main process does not know the mode: the bar alone keeps what is typed in it from the extension whose keyword it starts with.
describe('an extension keyword and the mode « Privé »', () => {
  const ID = 'abcdefghijklmnopabcdefghijklmnop'
  const keyworded = (): Shown => ({
    settings: { omniboxKeywords: true },
    extensions: [{ id: ID, name: 'Probe', version: '1', profileId: activeProfileId(createInitialState({ now: 1, newId: () => 'id' })), enabled: true, omniboxKeyword: 'kxp' }] as UiSnapshot['extensions']
  })

  it('asks the extension for suggestions while the mode is off', async () => {
    const c = await bar(keyworded())
    await write(c, 'kxp secret')
    expect(omniboxInput.mock.calls).toEqual([[{ extensionId: ID, text: 'secret' }]])
  })

  it('tells the extension nothing of what is typed in the mode', async () => {
    const c = await bar(keyworded())
    await enter(c)
    await write(c, 'kxp secret')
    expect(omniboxInput).not.toHaveBeenCalled()
  })
})
