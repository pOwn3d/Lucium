// @vitest-environment happy-dom
// SPEC § 7: only the chosen line of the command bar shows what ↩ does with it (its hint); the other lines stay quiet. The real bar mounted over two
// bookmarks, moved with the arrows (no window): the hint is on one line only, and goes down with ↓ and up with ↑.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { CommandBar } from './CommandBar'
import { installBridge, mount, settle, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null

async function bar(): Promise<HTMLElement> {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const bookmarks = [
    { id: 'b1', url: 'https://un.test/', title: 'Marque un', tags: [], addedAt: 1 },
    { id: 'b2', url: 'https://deux.test/', title: 'Marque deux', tags: [], addedAt: 2 },
    { id: 'b3', url: 'https://trois.test/', title: 'Marque trois', tags: [], addedAt: 3 }
  ]
  const shown = { ...state, bookmarks, settings: { ...state.settings, language: 'fr' as const, bookmarkManager: true } }
  const snapshot = { state: shown, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform: 'darwin', private: false } as unknown as UiSnapshot
  const own: Partial<LuciumApi> = { getSnapshot: async () => snapshot, searchHistory: (async () => []) as never, suggest: (async () => []) as never, omniboxInput: (async () => ({ suggestions: [] })) as never, omniboxCancel: () => {} }
  installBridge(own)
  mounted = mount(createElement(CommandBar, { mode: 'new', initial: '' }))
  await settle()
  return mounted.container
}

const field = (c: Element): HTMLInputElement => c.querySelector<HTMLInputElement>('input[role="combobox"]')!
const rows = (c: Element): Element[] => [...c.querySelectorAll('[role="option"]')]
const key = async (c: Element, name: string): Promise<void> => {
  await settle(() => void act(() => void field(c).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))))
}
/** The lines that write their hint, by their place in the list. */
const withHint = (c: Element): number[] => rows(c).flatMap((row, i) => (row.querySelector('.hint') ? [i] : []))
/** The line that is chosen (aria-selected), by its place in the list. */
const chosen = (c: Element): number => rows(c).findIndex((row) => row.getAttribute('aria-selected') === 'true')

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the hint of the lines of the command bar (SPEC § 7)', () => {
  it('is written on the chosen line only, and follows the arrows', async () => {
    const c = await bar()
    type(field(c), 'marque')
    await settle(() => new Promise((resolve) => setTimeout(resolve, 250)))
    // The first line is the search of the words typed: it has no hint of its own. The three bookmarks below it are told apart by the arrows.
    const bookmarks = rows(c).flatMap((row, i) => (row.textContent?.includes('Signet') ? [i] : []))
    expect(bookmarks).toHaveLength(3)
    expect(withHint(c)).toEqual([])
    for (const [step, line] of bookmarks.entries()) {
      await key(c, 'ArrowDown')
      expect(chosen(c), `step ${step}`).toBe(line)
      expect(withHint(c), `the hint with the chosen line ${line}`).toEqual([line])
      expect(rows(c)[line]!.querySelector('.hint')?.textContent).toBe(t('cmd.ouvrir-la-page'))
    }
    await key(c, 'ArrowUp')
    expect(withHint(c)).toEqual([bookmarks[1]])
  })
})
