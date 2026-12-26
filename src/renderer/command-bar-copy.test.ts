// « Copier l'adresse » and « Ouvrir une copie ici » on a line of the command bar: the real component, drawn with no window, a key sent to the handler it
// gives its field (as in command-bar-keys.test.ts), and what it asks of the main process recorded.

import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import { newTabOf, type Candidate } from '@shared/command-bar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, calls: [] as unknown[][] }))
vi.mock('./api', () => ({
  api: () => new Proxy({}, { get: (_target, name) => (...args: unknown[]) => (holder.calls.push([name, ...args]), Promise.resolve(true)) }),
  useSnapshot: () => holder.snapshot
}))

import { CommandBar } from './CommandBar'
import { CommandPreview } from './CommandPreview'

beforeAll(() => {
  vi.stubGlobal('window', { innerWidth: 2400, lucium: {}, matchMedia: () => ({ matches: false }) })
  vi.stubGlobal('requestAnimationFrame', () => 0)
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  setLanguage('fr')
  holder.calls = []
})
afterEach(() => setLanguage('fr'))

const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }

/** A tab on a tracked address in the first space, and the window on a second space. */
function twoSpaces(url = 'https://exemple.org/page?utm_source=x') {
  let state = createInitialState(ctx)
  const first = state.activeSpaceId
  state = reduce(state, { type: 'tab/open', url: 'https://exemple.org/page' }, ctx)
  // Set after the opening: the reducer opens some of these addresses only when the shell or an extension asks for them.
  state = { ...state, tabs: state.tabs.map((tab) => ({ ...tab, url, title: 'Exemple' })) }
  state = reduce(state, { type: 'space/create', name: 'Autre', emoji: '🧪', hue: 10 }, ctx)
  return { state, first }
}

const elementsOf = (node: ReactNode): ReactElement<Record<string, unknown>>[] => {
  if (Array.isArray(node)) return node.flatMap(elementsOf)
  if (!isValidElement(node)) return []
  const element = node as ReactElement<Record<string, unknown>>
  return [element, ...elementsOf(element.props['children'] as ReactNode)]
}

/** Draws the bar on « exemple » (the open tab leads), sends the key to its field if one is given, and answers the tree and whether the key was taken. */
function draw(key?: { key: string; shiftKey?: boolean }, initial = 'exemple', url?: string) {
  const { state } = twoSpaces(url)
  holder.snapshot = { state, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform: 'darwin' } as unknown as UiSnapshot
  let tree: ReactNode = null
  let taken: boolean | undefined
  const Probe = () => {
    tree = CommandBar({ mode: 'current', initial })
    if (key && taken === undefined) {
      const field = elementsOf(tree).find((element) => element.props['role'] === 'combobox')!
      const event = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: true, ...key, preventDefault: vi.fn() }
      ;(field.props['onKeyDown'] as (event: unknown) => void)(event)
      taken = event.preventDefault.mock.calls.length > 0
    }
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  const markup = renderToStaticMarkup(createElement(CommandBar, { mode: 'current', initial }))
  return { tree: tree as ReactNode, markup, taken }
}

const asked = (name: string) => holder.calls.filter((call) => call[0] === name)

describe('a line of an open tab in the command bar', () => {
  it('copies its address with ⇧⌘C, as « Copier l’URL » gives it, and keeps the bar open', () => {
    expect(draw({ key: 'C', shiftKey: true }).taken).toBe(true)
    expect(asked('writeClipboardText')).toEqual([['writeClipboardText', 'https://exemple.org/page']])
    expect(asked('closeOverlay')).toEqual([])
    expect(asked('dispatch')).toEqual([])
  })

  it('leaves ⇧⌘C to the menu when the line has no address', () => {
    expect(draw({ key: 'C', shiftKey: true }, '> réglages').taken).toBe(false)
    expect(asked('writeClipboardText')).toEqual([])
  })

  it('opens a copy with ⌘↩ without going to the tab nor leaving the space', () => {
    draw({ key: 'Enter' })
    expect(asked('submitUrl')).toEqual([['submitUrl', 'https://exemple.org/page?utm_source=x', 'new']])
    expect(asked('dispatch')).toEqual([])
    // What the main process does with it: the reducer opens it where the window is, and the tab of the other space stays as it is.
    const { state, first } = twoSpaces()
    const original = state.tabs.find((tab) => tab.spaceId === first)!
    const target = newTabOf({ kind: 'tab', tabId: original.id, url: original.url } as Candidate, state)
    expect(target.how).toBe('submit')
    const after = reduce(state, { type: 'tab/open', url: original.url }, ctx)
    expect(after.activeSpaceId).toBe(state.activeSpaceId)
    expect(after.tabs.filter((tab) => tab.url === original.url).map((tab) => tab.spaceId)).toEqual([first, state.activeSpaceId])
    expect(after.tabs).toContainEqual(original)
  })

  it('still goes to the tab with ↩ alone', () => {
    draw({ key: 'Enter', shiftKey: false, ...{ metaKey: false } })
    expect(asked('dispatch').map((call) => (call[1] as { type: string }).type)).toContain('tab/select')
    expect(asked('submitUrl')).toEqual([])
  })

  it('shows both keys in the preview column, whose entries are buttons, and ⌘↵ among the three reminders of the foot (SPEC § 7)', () => {
    const { tree, markup } = draw()
    const foot = /<div class="cb-foot">([\s\S]*?)<\/div>/.exec(markup)![1]!
    expect(foot).toContain('<kbd>⌘↵</kbd> ouvrir ici')
    expect(foot.match(/<kbd>/g)!.length).toBeLessThanOrEqual(3)
    expect(markup).toMatch(/<kbd>⌘↵<\/kbd>[\s\S]*?<button[^>]*>Ouvrir une copie ici<\/button>/)
    expect(markup).toMatch(/<kbd>⇧⌘C<\/kbd>[\s\S]*?<button[^>]*>Copier l’adresse<\/button>/)
    const preview = elementsOf(tree).find((element) => element.type === CommandPreview)!
    const run = preview.props['onRun'] as (what: string) => void
    run('copy-address')
    run('open-copy')
    expect(asked('writeClipboardText')).toEqual([['writeClipboardText', 'https://exemple.org/page']])
    expect(asked('submitUrl')).toEqual([['submitUrl', 'https://exemple.org/page?utm_source=x', 'new']])
  })

  it.each(['lucium-ui://extensions/', `chrome-extension://${'a'.repeat(32)}/options.html?q=secret`, 'view-source:https://exemple.org/a?b=1'])(
    'offers no copy of %s, and ⌘↩ goes to the tab instead of searching for its address',
    (url) => {
      draw({ key: 'Enter' }, 'exemple', url)
      expect(asked('submitUrl')).toEqual([])
      expect(asked('dispatch').map((call) => (call[1] as { type: string }).type)).toContain('tab/select')
      const { markup } = draw(undefined, 'exemple', url)
      expect(markup).toMatch(/<kbd>⇧⌘C<\/kbd>[\s\S]*?<button[^>]*>Copier l’adresse<\/button>/)
      expect(markup).not.toContain('<kbd>⌘↵</kbd>')
      expect(markup).not.toContain('Ouvrir une copie ici')
    }
  )
})

/** The bar on a tab of another space, or of the space on screen: the « Ouvrir ici » button of its row, if any. */
function row(here: boolean, initial = 'exemple', url?: string, little?: { id: string }, mode: 'current' | 'split' = 'current') {
  const built = twoSpaces(url)
  const { first } = built
  let { state } = built
  // The tab on screen is not listed: another one is put on screen in its space, so that its row is still there.
  if (here) state = reduce(reduce(state, { type: 'space/select', id: first }, ctx), { type: 'tab/open', url: 'https://autre.example/' }, ctx)
  // A split view leads with the search: the setting that puts the open tab first brings its row under the selection.
  if (mode === 'split') state = { ...state, settings: { ...state.settings, goToOpenTab: true } }
  holder.snapshot = { state, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform: 'darwin' } as unknown as UiSnapshot
  let tree: ReactNode = null
  const Probe = () => {
    tree = CommandBar({ mode, initial, ...(little ? { little } : {}) })
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  const markup = renderToStaticMarkup(createElement(CommandBar, { mode, initial, ...(little ? { little } : {}) }))
  return { markup, button: elementsOf(tree as ReactNode).find((element) => element.props['className'] === 'cb-open-here') }
}

describe('« Ouvrir ici » on the row of a tab of another space', () => {
  it('opens a copy here on a click, without the row going to the tab', () => {
    const { button, markup } = row(false)
    expect(markup).toMatch(/Aller à l’onglet<\/span><button type="button" class="cb-open-here" tabindex="0" title="Ouvrir ici \(⌘↵\)" aria-keyshortcuts="Meta\+Enter">Ouvrir ici<\/button>/)
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() }
    ;(button!.props['onMouseDown'] as (e: unknown) => void)(event)
    expect(event.stopPropagation).toHaveBeenCalled()
    expect(event.preventDefault).toHaveBeenCalled()
    ;(button!.props['onClick'] as () => void)()
    expect(asked('submitUrl')).toEqual([['submitUrl', 'https://exemple.org/page?utm_source=x', 'new']])
    expect(asked('dispatch').map((call) => (call[1] as { type: string }).type)).toEqual([])
    expect(asked('goToWindow')).toEqual([])
  })

  it('leaves the drawn key off its row, which keeps the room for the title', () => {
    expect(row(false).markup).not.toContain('class="keycap"')
    expect(row(true).markup).toContain('class="keycap"')
  })

  it('is announced by the foot of the split view too', () => {
    expect(row(false, 'exemple', undefined, undefined, 'split').markup).toContain('<kbd>⌘↵</kbd> ouvrir ici')
  })

  it('is absent for a tab of the space on screen, whose foot keeps « copie ici »', () => {
    const { button, markup } = row(true)
    expect(button).toBeUndefined()
    expect(markup).toContain('<kbd>⌘↵</kbd> ouvrir une copie dans un nouvel onglet')
    expect(markup).not.toContain('ouvrir ici')
  })

  it('is absent for a page that has no copy, and in a mini window', () => {
    expect(row(false, 'exemple', 'view-source:https://exemple.org/').button).toBeUndefined()
    expect(row(false, 'exemple', undefined, { id: 'w' }).button).toBeUndefined()
  })

  it.each([['en', 'Open Here', 'open here'], ['es', 'Abrir aquí', 'abrir aquí']] as const)('is worded in %s, on the row and in the foot', (language, button, foot) => {
    setLanguage(language)
    const { markup } = row(false)
    expect(markup).toContain(`>${button}</button>`)
    expect(markup).toContain(`<kbd>⌘↵</kbd> ${foot}`)
  })
})
