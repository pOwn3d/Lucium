// The two entries of « Traduire du texte… » that the main process wires itself: the selection of a page, and the Page menu. Both say whether they were asked
// from a private window. The real methods run on stand-ins for the window.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { setTextWindow, type FieldSelection } from './text-translate-window'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))

const { Browser } = await import('./browser')
const { webToolsFileItems } = await import('./web-tools-menu')
const methods = Browser.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

function spyWindow() {
  const open = vi.fn<(text?: string, field?: FieldSelection | null, fromPrivate?: boolean, spaceId?: string | null) => void>()
  setTextWindow({ open } as never)
  return open
}

afterEach(() => setTextWindow(null))

describe('« Traduire… » of a selection', () => {
  const run = async () => 'the cat'
  const self = (isPrivate: boolean, replaced: string[]) => ({
    pages: new Map([['t1', { replaceSelection: (text: string) => replaced.push(text) }]]),
    translatePageOf: () => ({ run }),
    store: { get: () => ({ tabs: [{ id: 't1', url: 'https://exemple.org/', spaceId: 'work' }] }) },
    isPrivate: () => isPrivate
  })

  it('gives the window the text, and the way to write back into a field only', async () => {
    const open = spyWindow()
    const replaced: string[] = []
    methods['translateInWindow']!.call(self(false, replaced), 't1', 'the cat', true)
    const [text, field, fromPrivate, space] = open.mock.calls[0]!
    // The space of the tab the text was selected in: its lock closes the window.
    expect([text, fromPrivate, space]).toEqual(['the cat', false, 'work'])
    expect(await field!.replace('le chat')).toBe(true)
    expect(replaced).toEqual(['le chat'])
    methods['translateInWindow']!.call(self(true, replaced), 't1', 'the cat', false)
    expect(open.mock.calls[1]).toEqual(['the cat', null, true, 'work'])
  })
})

describe('the Page menu', () => {
  const entry = (translateLocal: boolean, isPrivate: boolean) => {
    const state = { settings: { ...defaultSettings(), translateLocal }, tabs: [], spaces: [], splits: [], activeSpaceId: 's1', activeTabBySpace: {} }
    const items = webToolsFileItems({ browser: {} as never, store: { get: () => state } as never, acc: () => undefined, page: null, facts: {} as never, private: isPrivate, report: () => () => undefined })
    return items.flatMap((item) => (item.label === t('menu.traduire') ? (item.submenu as typeof items) : [])).find((item) => item.label === t('cmd.traduire-du-texte'))
  }

  it('opens the window, saying whether the menu is that of a private window, and has no entry with the translation off', () => {
    const open = spyWindow()
    for (const isPrivate of [false, true]) (entry(true, isPrivate)!.click as () => void)()
    expect(open.mock.calls).toEqual([['', null, false, 's1'], ['', null, true, 's1']])
    expect(entry(false, false)).toBeUndefined()
  })
})
