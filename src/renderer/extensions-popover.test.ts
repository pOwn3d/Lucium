// @vitest-environment happy-dom
// The popover of the « Extensions » button, mounted and used: a row for each extension of the profile on screen (its icon, its name, its pin), a click on
// the row opens the popup of the extension, the pin pins or unpins the icon, « Gérer les extensions… » stands in the foot, and the keys work.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { ExtensionInfo, UiSnapshot } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { STORE_URL } from '@shared/web-store'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { ExtensionsPopover } from './ExtensionsPopover'
import css from './extensions-popover.css?raw'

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

  it('lists the pinned extensions first, then the others, each group in alphabetical order (“a” and “B” as a reader sorts them, not by code point)', async () => {
    const named = (id: string, name: string): ExtensionInfo => ({ ...ALPHA, id: id.repeat(32), name })
    const list = [named('d', 'zeta'), named('e', 'Beta'), named('f', 'alpha'), named('g', 'Omega'), named('h', 'Gamma')]
    // Beta and alpha are unpinned: they come after the three pinned ones, which are in order too.
    const { container } = await popover(list, { unpinnedExtensions: ['e'.repeat(32), 'f'.repeat(32)] })
    expect([...container.querySelectorAll('.xm-name')].map((name) => name.textContent)).toEqual(['Gamma', 'Omega', 'zeta', 'alpha', 'Beta'])
  })

  it('keeps every row, in a list that scrolls, past eight rows', async () => {
    const many = Array.from({ length: 12 }, (_, n) => ({ ...ALPHA, id: String.fromCharCode(97 + n).repeat(32), name: `Ext ${String(n).padStart(2, '0')}` }))
    const { container } = await popover(many)
    expect(container.querySelectorAll('.xm-row')).toHaveLength(12)
    expect(container.querySelector('.lu-popover-foot')?.textContent).toBe(t('menu.gerer-les-extensions'))
  })
})

describe('with no extension in the profile', () => {
  it('says « Aucune extension », one sentence, a button for the store, and still offers « Gérer les extensions… »', async () => {
    const { container } = await popover([ELSEWHERE])
    expect(container.querySelector('.xm-empty h3')?.textContent).toBe(t('extmenu.empty-title'))
    expect(container.querySelector('.xm-empty p')?.textContent).toBe(t('extmenu.empty-text'))
    expect(container.querySelector('.xm-empty .lu-btn.secondary')?.textContent).toBe(t('extension-settings.ouvrir-le-chrome-web-store'))
    expect(container.querySelector('.xm-list')).toBeNull()
    expect(container.querySelector('.lu-popover-foot')?.textContent).toBe(t('menu.gerer-les-extensions'))
  })

  it('opens the page of the store in a tab by the usual way, and closes the popover: nothing else', async () => {
    const { container, calls } = await popover([])
    await click(container.querySelector<HTMLElement>('[data-action="extensions-store"]')!)
    expect(calls.dispatched).toEqual([{ type: 'tab/open', url: STORE_URL }])
    expect(calls.closed).toBe(1)
    expect(calls.activate).toEqual([])
  })

  it('has the texts in the three catalogues', async () => {
    for (const key of ['extmenu.empty-title', 'extmenu.empty-text'] as const) {
      expect(t(key)).not.toBe(key)
    }
  })
})

describe('the ring of the keyboard (mockup T07)', () => {
  it('is not drawn on a popover just opened, and is from the first key pressed', async () => {
    const { container } = await popover([ALPHA, BETA])
    const bubble = () => container.querySelector('.lu-popover')!
    expect(bubble().classList.contains('quiet')).toBe(true)
    await key(main(container, A), 'ArrowDown')
    expect(bubble().classList.contains('quiet')).toBe(false)
    expect(css).toContain('.xm.quiet :focus-visible { outline: none; }')
  })
})

describe('the measures of the designer (card 1775)', () => {
  const rule = (selector: string): string => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.[\]()']/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

  it('is 320 px wide, at most 376 px high (so that the list scrolls past eight rows), with rows of 36 px', () => {
    expect(rule('.lu-popover.xm')).toMatch(/width: 320px/)
    expect(rule('.lu-popover.xm')).toMatch(/max-height: 376px/)
    expect(rule('.xm-row')).toMatch(/height: 36px/)
    expect(rule('.xm-row')).not.toMatch(/min-height/)
  })

  it('shows the pin all the time (never only on hover), full when the extension is pinned and in outline when it is not', () => {
    expect(rule('.xm-pin')).not.toMatch(/opacity|visibility|display: none/)
    expect(css).not.toMatch(/\.xm-row:hover \.xm-pin|\.xm-pin\s*\{[^}]*opacity: 0/)
    expect(css).toMatch(/\.xm-pin\[aria-pressed='true'\] svg path \{ fill: currentColor; \}/)
    expect(css).not.toMatch(/\.xm-pin(?!\[aria-pressed='true'\])[^{]*svg path\s*\{[^}]*fill: currentColor/)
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
