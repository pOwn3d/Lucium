// @vitest-environment happy-dom
// The popover of the « Extensions » button, mounted and used: a row for each extension of the profile on screen (its icon, its name, its pin), a click on
// the row opens the popup of the extension, the pin pins or unpins the icon, « Gérer les extensions… » stands in the foot, and the keys work.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { ExtensionInfo, UiSnapshot } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { ExtensionsPopover } from './ExtensionsPopover'

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const C = 'c'.repeat(32)
const ALPHA: ExtensionInfo = { id: A, name: 'Alpha', version: '1.0', profileId: 'default', source: 'store', enabled: true }
const BETA: ExtensionInfo = { id: B, name: 'Beta', version: '1.0', profileId: 'default', source: 'unpacked', enabled: false }
const ELSEWHERE: ExtensionInfo = { id: C, name: 'Travail', version: '1.0', profileId: 'travail', source: 'store', enabled: true }
const ANCHOR = { x: 1000, y: 8, width: 28, height: 28 }

let mounted: Mounted | null = null
beforeEach(() => localStorage.clear())
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

interface Calls {
  activate: string[]
  dispatched: unknown[]
  closed: number
  opened: unknown[]
}

async function popover(extensions: ExtensionInfo[], settings: Partial<SidebarState['settings']> = {}): Promise<{ container: HTMLElement; calls: Calls }> {
  const ctx = { now: 1, newId: ((n = 0) => () => `id${++n}`)() }
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'settings/update', patch: settings }, ctx)
  const calls: Calls = { activate: [], dispatched: [], closed: 0, opened: [] }
  installBridge({
    getSnapshot: async () => ({ state, extensions, runtime: { tabs: {} }, private: false }) as unknown as UiSnapshot,
    activateExtension: (id: string) => void calls.activate.push(id),
    dispatch: async (action: unknown) => void calls.dispatched.push(action),
    closeOverlay: () => void (calls.closed += 1),
    openOverlay: (request: unknown) => void calls.opened.push(request)
  })
  mounted = mount(createElement(ExtensionsPopover, { anchor: ANCHOR }))
  await settle()
  return { container: mounted.container, calls }
}

const rowOf = (container: Element, id: string): HTMLElement => container.querySelector<HTMLElement>(`[data-extension="${id}"]`)!
const main = (container: Element, id: string): HTMLButtonElement => rowOf(container, id).querySelector<HTMLButtonElement>('.xm-main')!
const pin = (container: Element, id: string): HTMLButtonElement => rowOf(container, id).querySelector<HTMLButtonElement>('.xm-pin')!
const key = (target: Element, which: string) => settle(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: which, bubbles: true, cancelable: true })))

describe('the rows', () => {
  it('has the title « Extensions » and one row for each extension of the profile on screen, with its name and its icon', async () => {
    const { container } = await popover([ALPHA, BETA, ELSEWHERE])
    expect(container.querySelector('.lu-popover-head h2')?.textContent).toBe(t('toolbar.extensions'))
    expect([...container.querySelectorAll('.xm-row')].map((row) => row.getAttribute('data-extension'))).toEqual([A, B])
    expect(container.querySelector('.xm-name')?.textContent).toBe('Alpha')
    expect(rowOf(container, A).querySelector('img')?.getAttribute('src')).toBe(`crx://extension-icon/${A}/32/2?partition=persist%3Aprofile-default`)
  })

  it('has no submenu, no check on the right: one popover, one pin a row, and « Gérer les extensions… » in the foot', async () => {
    const { container } = await popover([ALPHA, BETA])
    expect(container.querySelector('[aria-haspopup="menu"], [role="menuitemcheckbox"], .lu-menu')).toBeNull()
    expect(container.querySelectorAll('.xm-pin')).toHaveLength(2)
    expect(container.querySelector('.lu-popover-foot')?.textContent).toBe(t('menu.gerer-les-extensions'))
  })

  it('draws the initial when an icon does not load, never a broken picture', async () => {
    const { container } = await popover([ALPHA])
    const img = rowOf(container, A).querySelector('img')!
    await settle(() => void img.dispatchEvent(new Event('error')))
    expect(rowOf(container, A).querySelector('img')).toBeNull()
    expect(rowOf(container, A).querySelector('.xm-letter')?.textContent).toBe('A')
  })

  it('says it plainly when the profile has no extension, and still offers « Gérer les extensions… »', async () => {
    const { container } = await popover([ELSEWHERE])
    expect(container.querySelector('.xm-empty')?.textContent).toBe(t('extmenu.empty'))
    expect(container.querySelector('.xm-manage')).not.toBeNull()
  })
})

describe('the pin', () => {
  it('is pressed for a pinned icon, and not pressed for an unpinned one, both with the tooltip of their name', async () => {
    const { container } = await popover([ALPHA, BETA], { unpinnedExtensions: [B] })
    expect(pin(container, A).getAttribute('aria-pressed')).toBe('true')
    expect(pin(container, A).title).toBe(t('extmenu.pin-named', { name: 'Alpha' }))
    expect(pin(container, B).getAttribute('aria-pressed')).toBe('false')
    expect(pin(container, B).title).toBe(t('extmenu.pin-named', { name: 'Beta' }))
    // The name of the button says what it pins; its state is aria-pressed, not a second wording.
    expect(pin(container, B).getAttribute('aria-label')).toBe(t('extmenu.pin-named', { name: 'Beta' }))
  })

  it('writes the setting: a pinned icon goes on the list of the unpinned, an unpinned one leaves it', async () => {
    const { container, calls } = await popover([ALPHA, BETA], { unpinnedExtensions: [B] })
    await click(pin(container, A))
    await click(pin(container, B))
    expect(calls.dispatched).toEqual([
      { type: 'settings/update', patch: { unpinnedExtensions: [B, A] } },
      { type: 'settings/update', patch: { unpinnedExtensions: [] } }
    ])
    // Pinning is not opening: the popover stays, and no popup is opened.
    expect(calls.closed).toBe(0)
    expect(calls.activate).toEqual([])
  })

  it('is not offered while the bar shows every icon (« Menu des icônes d’extensions » off): it would change nothing', async () => {
    const { container } = await popover([ALPHA], { extensionOverflow: false })
    expect(container.querySelector('.xm-pin')).toBeNull()
    expect(container.querySelector('.xm-main')).not.toBeNull()
  })
})

describe('opening an extension', () => {
  it('opens the popup of the extension when its row is clicked', async () => {
    const { container, calls } = await popover([ALPHA, BETA])
    await click(main(container, A))
    expect(calls.activate).toEqual([A])
  })

  it('dims a switched-off extension, says so to a screen reader, and opens nothing for it', async () => {
    const { container, calls } = await popover([ALPHA, BETA])
    expect(rowOf(container, B).classList.contains('off')).toBe(true)
    expect(main(container, B).getAttribute('aria-disabled')).toBe('true')
    expect(main(container, B).getAttribute('aria-label')).toBe(t('extmenu.off-named', { name: 'Beta' }))
    await click(main(container, B))
    expect(calls.activate).toEqual([])
  })

  it('« Gérer les extensions… » closes the popover and opens the extensions page of the Settings', async () => {
    const { container, calls } = await popover([ALPHA])
    await click(container.querySelector<HTMLElement>('.xm-manage')!)
    expect(calls.closed).toBe(1)
    expect(calls.opened).toEqual([{ panel: 'settings', pane: 'tools', anchor: 'extensions' }])
  })
})

describe('the keyboard', () => {
  it('starts on the first row, which is the one stop of the list for Tab; the arrows go down and up, Down from the last row reaches the foot', async () => {
    const { container } = await popover([ALPHA, BETA])
    expect(document.activeElement).toBe(main(container, A))
    expect(main(container, A).tabIndex).toBe(0)
    expect(main(container, B).tabIndex).toBe(-1)
    await key(main(container, A), 'ArrowDown')
    expect(document.activeElement).toBe(main(container, B))
    expect(main(container, B).tabIndex).toBe(0)
    await key(main(container, B), 'ArrowDown')
    expect(document.activeElement).toBe(container.querySelector('.xm-manage'))
    await key(document.activeElement!, 'ArrowUp')
    expect(document.activeElement).toBe(main(container, B))
    await key(main(container, B), 'ArrowUp')
    expect(document.activeElement).toBe(main(container, A))
  })

  it('goes from a row to its pin with Right and back with Left, and Home / End go to the first row / the foot', async () => {
    const { container } = await popover([ALPHA, BETA])
    await key(main(container, A), 'ArrowRight')
    expect(document.activeElement).toBe(pin(container, A))
    await key(pin(container, A), 'ArrowDown')
    expect(document.activeElement).toBe(pin(container, B))
    await key(pin(container, B), 'ArrowLeft')
    expect(document.activeElement).toBe(main(container, B))
    await key(main(container, B), 'Home')
    expect(document.activeElement).toBe(main(container, A))
    await key(main(container, A), 'End')
    expect(document.activeElement).toBe(container.querySelector('.xm-manage'))
  })

  it('closes with Escape', async () => {
    const { container, calls } = await popover([ALPHA])
    await key(main(container, A), 'Escape')
    expect(calls.closed).toBe(1)
  })
})
