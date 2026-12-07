// @vitest-environment happy-dom
// The « Privé » mode of the command bar and ⇧⌘↩ (Ctrl+Shift+Enter on Windows and Linux): the real bar mounted, its button and its keys, and what it
// asks of the main process. The main process's own refusal: src/main/shell/private-submit.test.ts.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import type { HistoryEntry, Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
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

interface Shown {
  platform?: Platform
  settings?: Partial<Settings>
  privateWindow?: boolean
  mode?: 'new' | 'current' | 'split'
  initial?: string
}

async function bar({ platform = 'darwin', settings = {}, privateWindow = false, mode = 'new', initial = '' }: Shown = {}): Promise<HTMLElement> {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const shown = { ...state, bookmarks: [{ id: 'b1', url: 'https://marque.test/', title: 'Marque', tags: [], addedAt: 1 }], settings: { ...state.settings, language: 'fr' as const, privateTabs: true, bookmarkManager: true, searchSuggestions: true, ...settings } }
  const snapshot = { state: shown, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform, private: privateWindow } as unknown as UiSnapshot
  const own: Partial<LuciumApi> = { getSnapshot: async () => snapshot, searchHistory: (async () => PAGES) as never, submitUrl: submitUrl as never, dispatch: dispatch as never, suggest: suggest as never }
  installBridge(own)
  mounted = mount(createElement(CommandBar, { mode, initial }))
  await settle()
  return mounted.container
}

const field = (c: Element): HTMLInputElement => c.querySelector<HTMLInputElement>('input[role="combobox"]')!
const privateButton = (c: Element): HTMLButtonElement | null => c.querySelector<HTMLButtonElement>('button.cb-private')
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
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('where « Privé » and ⇧⌘↩ exist', () => {
  it('has the button in a normal window with private tabs allowed, and nowhere else', async () => {
    expect(privateButton(await bar())?.textContent).toBe('Privé')
    for (const shown of [{ settings: { privateTabs: false } }, { privateWindow: true }, { mode: 'split' as const }]) {
      mounted?.unmount()
      const c = await bar(shown)
      expect(privateButton(c), JSON.stringify(shown)).toBeNull()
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

  it('opens nothing on a line with no page, and says so', async () => {
    const c = await bar({ platform })
    await write(c, '>')
    await key(c, 'Enter', shiftCommand(platform))
    expect(submitUrl).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(said(c)).toBe(t('cmd.prive-ligne-impossible'))
    expect(c.querySelector('.cb-refused')?.textContent).toBe(t('cmd.prive-ligne-impossible'))
  })

  it('is written in the foot as this system writes it', async () => {
    const c = await bar({ platform })
    expect(c.querySelector('.cb-foot')?.textContent).toContain(platform === 'darwin' ? '⇧⌘↵' : 'Ctrl+Maj+Entrée')
  })
})

describe('the mode « Privé »', () => {
  const on = async (c: Element): Promise<void> => click(privateButton(c)!)

  it('says it is on: strip, pressed button, name of the field, announcement; the focus is in the field', async () => {
    const c = await bar()
    await on(c)
    expect(privateButton(c)?.getAttribute('aria-pressed')).toBe('true')
    expect(c.querySelector('.cb-strip-private')?.textContent).toContain(t('toolbar.onglet-prive-rien-n-est-enregistre'))
    expect(field(c).getAttribute('aria-label')).toBe(t('cmd.prive-champ'))
    expect(said(c)).toBe(t('cmd.prive-active'))
    expect(document.activeElement).toBe(field(c))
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
    suggest.mockClear()
    await on(c)
    await write(c, 'secret')
    expect(suggest).not.toHaveBeenCalled()
  })

  it('is left by the button, the cross of the strip and ⌫ on the empty field, and ordinary again', async () => {
    const c = await bar()
    for (const leave of [() => on(c), () => click(c.querySelector('.cb-strip-private .cb-strip-close')!), () => key(c, 'Backspace')]) {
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
