// @vitest-environment happy-dom
// The look of the first-launch guide (card 1776): the sheet opens on its title and not on a button with a ring; the cards of step 1 say a name and carry a
// round check when chosen, with no thick frame and no scroll of their own; « Plus tard » is a real secondary button; a sheet is centred in the layer.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ImportSourceInfo } from '@shared/import-sources'
import { createInitialState } from '@shared/sidebar'
import { button, click, mount, settle, type Mounted } from './dom.test-support'
import firstLaunchCss from './first-launch.css?raw'
import uiCss from './ui/ui.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, bridge: {} as Record<string, (...args: unknown[]) => unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => holder.snapshot }))

import { FirstLaunchSheet } from './FirstLaunchSheet'

const SAFARI: ImportSourceInfo = { id: 'safari', name: 'Safari', blurb: 'Nous pouvons importer vos signets depuis Safari. macOS demande l’accès complet au disque.', categories: ['bookmarks'], profiles: [], found: true }
const CHROME: ImportSourceInfo = { id: 'chrome', name: 'Chrome', blurb: 'Nous pouvons importer vos signets depuis Chrome.', categories: ['bookmarks'], profiles: [], found: true }

let mounted: Mounted | null = null

beforeEach(() => {
  setLanguage('fr')
  holder.snapshot = { state: createInitialState({ now: 1, newId: () => 'id' }), runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  holder.bridge = { importSources: () => Promise.resolve([SAFARI, CHROME]), openOverlay: () => undefined, closeOverlay: () => undefined, dispatch: () => Promise.resolve() }
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

/** The declarations of the rule written exactly `selector { … }` in a sheet (comments left out), or null. */
const ruleOf = (css: string, selector: string): string | null => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const start = plain.split('\n').findIndex((line) => line.startsWith(`${selector} {`))
  return start < 0 ? null : plain.split('\n')[start]!.slice(selector.length + 2).replace(/\}\s*$/, '')
}

describe('the guide when it opens', () => {
  it('puts the focus on « Suivant » (mockup T01), and gives it back to the main button when « Retour » leaves the page', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    expect(document.activeElement).toBe(button(mounted.container, t('first-launch.suivant')))
    await click(button(mounted.container, t('first-launch.suivant')))
    await click(button(mounted.container, t('import-sheet.retour')))
    expect(document.activeElement).toBe(button(mounted.container, t('first-launch.suivant')))
  })

  it('is the form sheet of 520 px, with the step and its three segments in the header', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    expect(mounted.container.querySelector('.lu-sheet')?.getAttribute('data-width')).toBe('520')
    const head = mounted.container.querySelector('.lu-sheet-head .fl-progress')!
    expect(head.textContent).toBe(t('first-launch.etape-i-sur-n', { i: 1, n: 3 }))
    expect(head.querySelectorAll('.fl-segments span')).toHaveLength(3)
    expect(head.querySelectorAll('.fl-segments span.done')).toHaveLength(1)
  })
})

describe('the cards of step 1', () => {
  it('say a name only: one for each browser found and one to start empty, the long sentence of a browser is not on its card', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    const cards = [...mounted.container.querySelectorAll('.fl-card')]
    expect(cards.map((card) => card.querySelector('.fl-card-name')!.firstChild!.textContent)).toEqual(['Safari', 'Chrome', t('first-launch.commencer-vide')])
    expect(mounted.container.querySelectorAll('.fl-card .fl-card-text').length).toBe(0)
  })

  it('mark the chosen card once, with the round radio at its left, and only that one', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    const marked = () => [...mounted!.container.querySelectorAll('.fl-card')].map((card) => card.classList.contains('chosen'))
    for (const card of mounted.container.querySelectorAll('.fl-card')) expect([...card.children].map((child) => child.className || child.tagName)).toEqual(['INPUT', 'fl-mark', 'fl-card-name'])
    // Nothing brought is the way in: the last card is the chosen one.
    expect(marked()).toEqual([false, false, true])
    await click(mounted.container.querySelector<HTMLInputElement>('input[name="first-launch-source"]')!)
    expect(marked()).toEqual([true, false, false])
    expect(mounted.container.querySelector('.fl-card.chosen .fl-card-name')?.firstChild?.textContent).toBe('Safari')
  })

  /** The help lines of the step itself (the foot of the sheet has one of its own). */
  const helps = () => [...mounted!.container.querySelectorAll('.lu-sheet-form .lu-help')].map((help) => help.textContent).filter((text) => !text?.includes('Premier lancement'))
  /** Where the disk access is said: the name of the browser whose card carries each note. */
  const notes = () => [...mounted!.container.querySelectorAll('.fl-card-note')].map((note) => [note.parentElement!.firstChild!.textContent, note.textContent])

  it('say on the card of Safari, before any choice, that it needs the full disk access, and only once after it is chosen', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    const said = () => mounted!.container.querySelector('.lu-sheet-form')!.textContent!.split('Accès complet au disque demandé').length - 1
    expect(notes()).toEqual([['Safari', 'Accès complet au disque demandé']])
    expect(said()).toBe(1)
    await click(mounted.container.querySelector<HTMLInputElement>('input[name="first-launch-source"]')!)
    expect(notes()).toEqual([['Safari', 'Accès complet au disque demandé']])
    expect(said()).toBe(1)
    expect(helps()).toEqual([])
  })

  it('write what another chosen browser would bring under the list', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    await click(mounted.container.querySelectorAll<HTMLInputElement>('input[name="first-launch-source"]')[1]!)
    expect(mounted.container.querySelector('.fl-what .lu-help')?.textContent).toBe(CHROME.blurb)
  })

  it('say nothing of the disk when Safari is not listed', async () => {
    holder.bridge = { ...holder.bridge, importSources: () => Promise.resolve([CHROME]) }
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    expect(notes()).toEqual([])
    expect(helps()).toEqual([])
  })
})

describe('the foot of the guide', () => {
  it('draws « Plus tard » as text at the left, so that it does not compete with « Suivant » (mockup T01)', async () => {
    mounted = mount(createElement(FirstLaunchSheet))
    await settle()
    const later = button(mounted.container, t('first-launch.plus-tard'))
    expect(later.classList.contains('text')).toBe(true)
    expect(later.closest('.lu-foot-start')).not.toBeNull()
  })
})

describe('the stylesheets of the guide', () => {
  it('draws the chosen card with a thin accent contour on the soft accent ground, and fills its round mark', () => {
    const chosen = ruleOf(firstLaunchCss, '.fl-card.chosen')!
    expect(chosen).toContain('inset 0 0 0 var(--trait) var(--accent)')
    expect(chosen).toContain('background: var(--accent-doux)')
    expect(ruleOf(firstLaunchCss, '.fl-card.chosen .fl-mark')).toContain('inset 0 0 0 5px var(--accent)')
  })

  it('leaves the cards in the flow of the sheet: no height of their own and no scroll bar inside the list', () => {
    const list = ruleOf(firstLaunchCss, '.fl-cards')!
    expect(list).not.toMatch(/max-height|overflow/)
  })

  it('rings the chosen colour thinly, with the thickness of a line and not of a frame', () => {
    const chosen = ruleOf(firstLaunchCss, '.color-chip.selected, .color-chip.selected:hover')!
    expect(chosen).toContain('var(--trait)')
    expect(chosen).not.toMatch(/\b[4-9]px/)
  })

  it('keeps one ring only on the chosen colour taken by keyboard: the thin ring is dropped so the focus outline stands alone', () => {
    const focused = ruleOf(firstLaunchCss, '.lu .color-chip.selected:focus-visible')
    expect(focused).not.toBeNull()
    expect(focused).toMatch(/box-shadow:\s*none/)
  })

  it('hangs a sheet under the toolbar, 20 px below the top of the page area', () => {
    for (const layer of ['.backdrop:has(> .lu-scrim), .backdrop:has(> .lp)']) {
      expect(ruleOf(uiCss, layer)).toContain('align-items: flex-start')
      expect(ruleOf(uiCss, layer)).toContain('padding: calc(var(--page-t, 0px) + var(--e-5))')
    }
  })

  it('dims the window behind every sheet with the veil, as the library does (SPEC § 19.6)', () => {
    expect(ruleOf(uiCss, '.backdrop:has(> .lu-scrim), .backdrop:has(> .lp)')).toContain('background: var(--voile)')
  })
})
