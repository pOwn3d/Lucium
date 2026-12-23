// @vitest-environment happy-dom
// « Copier l'adresse » and « Coller et aller » at the right of the field (mockup O01), the bar mounted in a document with a clipboard that is a fake.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLanguage, setLanguage, t } from '@shared/i18n'
import type { CommandBarMode, UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import { CommandBar } from './CommandBar'
import { button, click, mount, settle, type, type Mounted } from './dom.test-support'

const PAGE = 'https://exemple.org/un/chemin?q=1#ancre'
let mounted: Mounted | null = null
let calls: unknown[][] = []
let clipboard = 'exemple.net'

function snapshot(platform: string): UiSnapshot {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url: PAGE }, ctx)
  return { state, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform } as unknown as UiSnapshot
}

async function bar({ mode = 'current' as CommandBarMode, initial = PAGE, platform = 'darwin', little = false } = {}): Promise<HTMLElement> {
  const base = snapshot(platform)
  // The language of the settings is the one the bridge applies: the one the test asked for.
  const shown = { ...base, state: { ...base.state, settings: { ...base.state.settings, language: getLanguage() } } }
  const answers: Record<string, () => unknown> = {
    getSnapshot: () => shown,
    searchHistory: () => [],
    suggest: () => [],
    readClipboardText: () => ({ ok: true, text: clipboard }),
    writeClipboardText: () => true
  }
  ;(window as unknown as { lucium: unknown }).lucium = new Proxy({}, {
    get: (_target, name: string) =>
      name.startsWith('on') ? () => () => undefined : (...args: unknown[]) => (calls.push([name, ...args]), Promise.resolve(answers[name]?.()))
  })
  mounted = mount(createElement(CommandBar, { mode, initial, ...(little ? { little: { id: 'w1' } } : {}) }))
  await settle()
  return mounted.container
}

const asked = (name: string) => calls.filter((call) => call[0] === name)
const buttons = (container: Element): HTMLButtonElement[] => [...container.querySelectorAll<HTMLButtonElement>('.palette-head .cb-head-btn')]
const names = (container: Element): string[] => buttons(container).map((b) => b.getAttribute('aria-label')!)
const named = (container: Element, name: string): HTMLButtonElement => buttons(container).find((b) => b.getAttribute('aria-label') === name)!
const tipOf = (b: Element): string => b.querySelector('.cb-tip')!.textContent!
const press = async (b: HTMLButtonElement): Promise<void> => {
  await click(b)
  await settle()
}

beforeEach(() => {
  setLanguage('fr')
  calls = []
  clipboard = 'exemple.net'
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
  setLanguage('fr')
})

describe('the two buttons at the right of the field', () => {
  it('are « Copier l’adresse » then « Coller et aller » over a page (⌘L), after the field', async () => {
    const container = await bar()
    expect(names(container)).toEqual(['Copier l’adresse', 'Coller et aller'])
    const input = container.querySelector('input[role="combobox"]')!
    expect(input.compareDocumentPosition(buttons(container)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each(['new', 'split', 'tabs'] as const)('are « Coller et aller » alone in the « %s » bar, enabled', async (mode) => {
    const container = await bar({ mode, initial: '' })
    expect(names(container)).toEqual(['Coller et aller'])
    expect(buttons(container)[0]!.disabled).toBe(false)
  })

  it('are absent from a mini window', async () => {
    expect(buttons(await bar({ mode: 'little', initial: '', little: true }))).toEqual([])
  })

  it.each(['win32', 'linux'])('are the same on %s, with no key in their names', async (platform) => {
    expect(names(await bar({ platform }))).toEqual(['Copier l’adresse', 'Coller et aller'])
  })

  it.each([
    ['fr', ['Copier l’adresse', 'Coller et aller']],
    ['en', ['Copy Address', 'Paste and go']],
    ['es', ['Copiar dirección', 'Pegar e ir']]
  ] as const)('are named in %s as their tooltip says', async (language, expected) => {
    setLanguage(language)
    const container = await bar()
    expect(names(container)).toEqual(expected)
    expect(buttons(container).map(tipOf)).toEqual(expected)
  })

  it('are native buttons out of the Tab order, named, which leave the focus in the field on a click', async () => {
    const found = buttons(await bar())
    expect(found).toHaveLength(2)
    for (const b of found) {
      expect(b.tagName).toBe('BUTTON')
      expect(b.type).toBe('button')
      expect(b.tabIndex).toBe(-1)
      // Out of the order, not out of the tree: a screen reader still finds it by its name.
      expect(b.getAttribute('aria-label')).not.toBe('')
      expect(b.closest('[aria-hidden]')).toBeNull()
      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      b.dispatchEvent(down)
      expect(down.defaultPrevented).toBe(true)
    }
  })
})

describe('« Copier l’adresse »', () => {
  it('copies the whole address of the page, whatever is in the field, and shows a tick for 2 s', async () => {
    // Before the bar is mounted: its clock keeps the `setTimeout` it finds then. Only the test moves it.
    vi.useFakeTimers()
    const container = await bar()
    type(container.querySelector<HTMLInputElement>('input[role="combobox"]')!, 'autre chose')
    await settle()
    const copy = named(container, 'Copier l’adresse')
    await act(async () => copy.click())
    expect(asked('writeClipboardText')).toEqual([['writeClipboardText', PAGE]])
    expect(asked('closeOverlay')).toEqual([])
    expect(copy.getAttribute('aria-label')).toBe('Copié')
    expect(tipOf(copy)).toBe('Copié')
    expect(copy.className).toContain('done')
    act(() => void vi.advanceTimersByTime(1999))
    expect(copy.className).toContain('done')
    act(() => void vi.advanceTimersByTime(1))
    expect(copy.className).not.toContain('done')
    expect(copy.getAttribute('aria-label')).toBe('Copier l’adresse')
  })
})

describe('« Coller et aller »', () => {
  it('does not read the clipboard before the click', async () => {
    await bar()
    expect(asked('readClipboardText')).toEqual([])
  })

  it.each([
    ['an address', 'https://exemple.net/page', 'current'],
    ['words to search', 'phare et marée', 'new'],
    ['an address, in a split view', 'exemple.net', 'split']
  ] as const)('sends %s as ↩ does', async (_what, text, mode) => {
    clipboard = text
    const container = await bar({ mode, initial: '' })
    await press(named(container, 'Coller et aller'))
    expect(asked('readClipboardText')).toHaveLength(1)
    expect(asked('submitUrl')).toEqual([['submitUrl', text, mode]])
  })

  it('does nothing with an empty clipboard, and the tooltip says so for a moment', async () => {
    clipboard = '  \n '
    const container = await bar()
    const paste = named(container, 'Coller et aller')
    await press(paste)
    expect(asked('submitUrl')).toEqual([])
    expect(asked('closeOverlay')).toEqual([])
    expect(tipOf(paste)).toBe('Presse-papiers vide')
    expect(paste.getAttribute('aria-label')).toBe('Presse-papiers vide')
    expect(paste.querySelector('.cb-tip')!.className).toContain('show')
    expect(container.querySelector('.cb-clip-note')!.textContent).toBe('Presse-papiers vide')
    expect(container.querySelector('.cb-clip-note')!.className).not.toContain('problem')
  })
})

describe('the two commands of the « Actions » filter', () => {
  const rows = (container: Element): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('li[role="option"]')]
  const row = (container: Element, label: string): HTMLElement | undefined => rows(container).find((li) => li.querySelector('.label')?.textContent === label)

  /** The bar narrowed to « Actions », with `text` typed. */
  async function actions(text: string, options: Parameters<typeof bar>[0] = {}): Promise<HTMLElement> {
    const container = await bar(options)
    await click(button(container, t('cmd.filtre-commandes')))
    type(container.querySelector<HTMLInputElement>('input[role="combobox"]')!, text)
    await settle()
    return container
  }
  const choose = async (line: HTMLElement): Promise<void> => {
    await act(async () => void line.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })))
    await settle()
  }

  it.each([
    ['fr', 'coller', 'Coller et aller', 'adresse', 'Copier l’adresse'],
    ['en', 'paste', 'Paste and go', 'address', 'Copy Address'],
    ['es', 'pegar', 'Pegar e ir', 'dirección', 'Copiar dirección']
  ] as const)('are listed there in %s', async (language, pasteWord, pasteLabel, copyWord, copyLabel) => {
    setLanguage(language)
    expect(row(await actions(pasteWord), pasteLabel)).toBeDefined()
    mounted?.unmount()
    expect(row(await actions(copyWord), copyLabel)).toBeDefined()
  })

  it('« Coller et aller » reads the clipboard when chosen, not before, and goes where ↩ would', async () => {
    const container = await actions('coller', { mode: 'new', initial: '' })
    expect(asked('readClipboardText')).toEqual([])
    await choose(row(container, 'Coller et aller')!)
    expect(asked('readClipboardText')).toHaveLength(1)
    expect(asked('submitUrl')).toEqual([['submitUrl', 'exemple.net', 'new']])
    expect(asked('closeOverlay')).toEqual([])
  })

  it('« Coller et aller » with an empty clipboard leaves the bar open and says so', async () => {
    clipboard = ''
    const container = await actions('coller')
    await choose(row(container, 'Coller et aller')!)
    expect(asked('submitUrl')).toEqual([])
    expect(asked('closeOverlay')).toEqual([])
    expect(container.querySelector('.cb-clip-note')!.textContent).toBe('Presse-papiers vide')
  })
})
