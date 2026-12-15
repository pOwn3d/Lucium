// The command bar's row of filters and its foot, and the size and shape of its card, rendered to markup with the real component and a fake
// bridge (no window). Where a key or a pointer cannot be sent, the component is called as a function and the handler it hands to the field or to a button is called
// (as site-permissions.test.ts does). The style sheet is read as text: its rules are the contract of the size and the shape.

import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { BAR_WIDTH, barBoxFor, barLayout } from '@shared/command-bar'
import { setLanguage } from '@shared/i18n'
import { COMMAND_BAR_SHAPES, COMMAND_BAR_SIZES, type CommandBarShape, type CommandBarSize, type Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import type { UiSnapshot } from '@shared/ipc'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, bridge: {} as Record<string, unknown> }))
vi.mock('./api', () => ({ api: () => holder.bridge, useSnapshot: () => holder.snapshot }))

import { CommandBar } from './CommandBar'
import { SettingsView } from './SettingsWindow'
import { CommandBarSettings } from './SearchSettings'
import { dropDown } from './render.test-support'
import { Select } from './ui/Select'
import { Segmented } from './ui/controls'
import { TabSearch } from './TabSearch'
import commandBarCss from './command-bar.css?raw'

const ctx = { now: 1, newId: () => 'id' }

/** A snapshot of a window with its one empty space and these settings (and, when asked, one open page: at this address if one is given). */
function snapshotWith(patch: Partial<Settings> = {}, options: { page?: boolean | string } = {}): UiSnapshot {
  let state = createInitialState(ctx)
  state = { ...state, settings: { ...state.settings, ...patch } }
  if (options.page) {
    const tab = { id: 't1', spaceId: state.activeSpaceId, url: typeof options.page === 'string' ? options.page : 'https://exemple.org/page', title: 'Une page', pinned: false } as never
    state = { ...state, tabs: [tab], activeTabBySpace: { ...state.activeTabBySpace, [state.activeSpaceId]: 't1' } }
  }
  return { state, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [] } as unknown as UiSnapshot
}

/** The bar drawn for these settings. */
function bar(patch: Partial<Settings> = {}, props: { mode?: 'current' | 'new' | 'split' | 'tabs'; initial?: string; little?: boolean } = {}, options: { page?: boolean } = {}): string {
  holder.snapshot = snapshotWith(patch, options)
  return renderToStaticMarkup(createElement(CommandBar, { mode: props.mode ?? 'current', initial: props.initial ?? '', ...(props.little ? { little: { id: 'little-1' } } : {}) }))
}

/** The custom properties set in line on the card (what the style sheet reads), or null when there is no style attribute. */
function cardVariables(markup: string): Record<string, string> | null {
  const style = /<div class="palette[^"]*" role="dialog"[^>]*?style="([^"]*)"/.exec(markup)?.[1]
  if (style === undefined) return null
  return Object.fromEntries([...style.matchAll(/(--[a-z-]+):([^;]+)/g)].map((m) => [m[1]!, m[2]!.trim()]))
}

/** Every element of a tree, depth first (a component called as a function returns its elements, not their markup). */
function elementsOf(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elementsOf)
  if (!isValidElement(node)) return []
  const element = node as ReactElement<Record<string, unknown>>
  return [element, ...elementsOf(element.props['children'] as ReactNode)]
}

/** The bar as the elements it returns (it keeps state, so it is called while a render is going on). */
function barElements(patch: Partial<Settings> = {}, props: { initial?: string } = {}, options: { page?: boolean | string } = {}): ReactElement<Record<string, unknown>>[] {
  holder.snapshot = snapshotWith(patch, options)
  let tree: ReactNode = null
  const Probe = () => {
    tree = CommandBar({ mode: 'current', initial: props.initial ?? '' })
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  return elementsOf(tree)
}

beforeAll(() => {
  vi.stubGlobal('window', { innerWidth: 2400, lucium: {}, matchMedia: () => ({ matches: false }) })
  vi.stubGlobal('requestAnimationFrame', () => 0)
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => setLanguage('fr'))
afterEach(() => {
  setLanguage('fr')
  holder.bridge = {}
})

describe('the row of the filters (design handoff § 7)', () => {
  const row = (markup: string) => /<div class="cb-chips[^"]*">([\s\S]*?)<\/div><div class="cb-body">/.exec(markup)?.[1] ?? ''

  it('is « Tout », the tabs, the bookmarks, the history and the actions, as plain words, then « Privé » (private tabs are allowed by default)', () => {
    const chips = row(bar())
    expect(chips).not.toBe('')
    const words = [...chips.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]*>/g, ''))
    expect(words).toEqual(['Tout', 'Onglets', 'Signets', 'Historique', 'Actions', 'Privé'])
    // No mark of the letter that names a genre when it is typed first: the words are the filters.
    expect(/<div class="cb-genres"[^>]*>([\s\S]*?)<\/div>/.exec(chips)?.[1]).not.toContain('<kbd')
  })

  it('has « Tout » pressed while the bar is not narrowed, and only that one', () => {
    const group = /<div class="cb-genres" role="group" aria-label="Filtrer par type">([\s\S]*?)<\/div>/.exec(bar())?.[1] ?? ''
    expect([...group.matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1])).toEqual(['true', 'false', 'false', 'false', 'false'])
    expect(/<button[^>]*aria-pressed="true"[^>]*>([^<]*)</.exec(group)?.[1]).toBe('Tout')
  })

  it('no longer has the buttons « Notifications », « Copier », « Coller » and « Raccourcis »: they are typed, or done with the keys', () => {
    const markup = bar()
    for (const gone of ['cb-quick', 'cb-clip"', 'cb-clip-copy', 'cb-clip-paste', 'palette-info', 'palette-help']) expect(markup, gone).not.toContain(gone)
    for (const word of ['>Notifications<', '>Copier<', '>Coller<', '>Raccourcis']) expect(markup, word).not.toContain(word)
  })

  it('keeps the place of what the bar says (a page forgotten, a refusal) in the markup, so that a screen reader hears it', () => {
    expect(row(bar())).toContain('<span class="cb-clip-note " role="status" aria-live="polite" aria-atomic="true"></span>')
  })

  it('reads in English when the interface does', () => {
    setLanguage('en')
    const chips = row(bar())
    expect([...chips.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]*>/g, '')).slice(0, 5)).toEqual(['All', 'Tabs', 'Bookmarks', 'History', 'Actions'])
  })

  it('moves to the next filter with ⇥ on the field, and leaves Shift+⇥ to the focus', () => {
    const field = barElements().find((element) => element.props['role'] === 'combobox')
    expect(field).toBeDefined()
    const onKeyDown = field!.props['onKeyDown'] as (event: unknown) => void
    const tab = { key: 'Tab', shiftKey: false, preventDefault: vi.fn() }
    onKeyDown(tab)
    // The key is taken by the bar: the focus does not leave the field for the next control.
    expect(tab.preventDefault).toHaveBeenCalledTimes(1)
    const back = { key: 'Tab', shiftKey: true, preventDefault: vi.fn() }
    onKeyDown(back)
    expect(back.preventDefault).not.toHaveBeenCalled()
  })
})

describe('the foot of the card', () => {
  const foot = (markup: string) => /<div class="cb-foot">([\s\S]*?)<span class="cb-foot-spacer">/.exec(markup)?.[1] ?? ''

  it('says three reminders at most, and « ⇥ filtre suivant » is one of them', () => {
    const reminders = foot(bar())
    expect([...reminders.matchAll(/<kbd>/g)].length).toBeGreaterThan(0)
    expect([...reminders.matchAll(/<kbd>/g)].length).toBeLessThanOrEqual(3)
    expect(reminders).toContain('<kbd>⇥</kbd> filtre suivant')
  })

  it('says three at most in the bar opened for a split view too', () => {
    const reminders = foot(bar({}, { mode: 'split' }))
    expect([...reminders.matchAll(/<kbd>/g)].length).toBeLessThanOrEqual(3)
    expect(reminders).toContain('ouvrir à droite')
  })
})

describe('the preview of the highlighted line', () => {
  it('is not drawn for a search nothing of the bar answers: the card keeps the list alone, and the sentence says so under the line that searches the web', () => {
    const markup = bar({}, { initial: 'zzzzqx wwwwv' })
    expect(markup).not.toContain('cb-wide')
    expect(markup).not.toContain('class="cb-preview"')
    expect(markup).toContain('<p class="cb-nomatch">Aucun onglet, signet ni page de l’historique ne correspond.</p>')
  })

  it('is drawn for an address, which is a page', () => {
    const markup = bar({}, { initial: 'https://exemple.org/page' })
    expect(markup).toContain('cb-wide')
    expect(markup).toContain('class="cb-preview"')
    expect(markup).not.toContain('cb-nomatch')
  })

  it('says nothing under the list while nothing is typed', () => {
    expect(bar()).not.toContain('cb-nomatch')
  })
})

describe('the size and the shape of the card', () => {
  // `@` narrows the bar to the open tabs: with none that answers, there are no lines to choose from and the card holds the field alone.
  const ALONE = '@zzzzzz'

  // The window of these tests is 2400 px wide: « Auto » is 46 % of it, 1104 px, and the preview column is 40 % of that card (SPEC § 19.8).
  it('is, by default, « Auto »: 46 % of the window, the same width whether the preview is there or not, a list of 380 px and a preview column of 40 % of the card', () => {
    const markup = bar()
    expect(cardVariables(markup)).toMatchObject({ '--cb-width': '1104px', '--cb-list': '380px', '--cb-preview': '442px' })
    expect(cardVariables(bar({}, { initial: 'https://exemple.org/page' }))).toMatchObject({ '--cb-width': '1104px' })
    expect(barLayout(1, false)).toEqual({ width: BAR_WIDTH.results, preview: true })
  })

  it('is, by default, the card of « Auto » for the field alone', () => {
    const markup = bar({}, { initial: ALONE })
    expect(markup).not.toContain('cb-wide')
    expect(markup).toContain('role="combobox"')
    expect(markup).toContain('aria-expanded="false"')
    expect(cardVariables(markup)).toMatchObject({ '--cb-width': '1104px', '--cb-list': '380px', '--cb-preview': '442px' })
    expect(barLayout(0, false)).toEqual({ width: BAR_WIDTH.field, preview: false })
  })

  it.each(COMMAND_BAR_SIZES.flatMap((size) => COMMAND_BAR_SHAPES.map((shape) => [size, shape] as const)))('reads %s and %s from the settings, and sets what barBox says, with lines and for the field alone', (size: CommandBarSize, shape: CommandBarShape) => {
    const box = barBoxFor(size, shape, 0, 2400)
    const withLines = bar({ commandBarSize: size, commandBarShape: shape }, { initial: 'https://exemple.org/page' })
    expect(withLines).toContain('cb-wide')
    // The width is that of the size and the shape, with the preview column or without it.
    expect(cardVariables(withLines)).toMatchObject({ '--cb-width': `${box.width}px`, '--cb-list': `${box.list}px`, '--cb-preview': `${box.previewWidth}px`, '--cb-scale': String(box.scale) })
    const alone = bar({ commandBarSize: size, commandBarShape: shape }, { initial: ALONE })
    expect(alone).not.toContain('cb-wide')
    expect(cardVariables(alone)).toMatchObject({ '--cb-width': `${box.width}px`, '--cb-list': `${box.list}px` })
  })

  it('makes the text and the rows larger for XL than for S, and leaves the width to « Auto » (SPEC § 19.8)', () => {
    const small = cardVariables(bar({ commandBarSize: 's' }))!
    const large = cardVariables(bar({ commandBarSize: 'xl' }))!
    expect(Number(large['--cb-scale'])).toBeGreaterThan(Number(small['--cb-scale']))
    expect(large['--cb-width']).toBe(small['--cb-width'])
  })

  it('gives back the default card for a setting that is not one of the words', () => {
    const damaged = cardVariables(bar({ commandBarSize: 'huge' as never, commandBarShape: 7 as never }))!
    expect(damaged).toEqual(cardVariables(bar())!)
  })

  it('keeps the split view as it was, with the size applied to its card', () => {
    const markup = bar({ commandBarSize: 'l' }, { mode: 'split' })
    expect(markup).toContain('cb-split')
    expect(parseInt(cardVariables(markup)!['--cb-width']!, 10)).toBeGreaterThan(560)
  })

  describe('as a share of the window', () => {
    // The window of these tests is a stub (beforeAll above): its width is set on it, and put back after each test.
    const windowStub = () => (globalThis as unknown as { window: { innerWidth?: number } }).window
    afterEach(() => {
      delete windowStub().innerWidth
    })

    it('takes over from the size: the card is that share of the window wide, and its text and rows are scaled by the size, with a variable the style sheet zooms them with', () => {
      windowStub().innerWidth = 2240
      const markup = bar({ commandBarSize: 's', commandBarWidthPercent: 50 }, { initial: ALONE })
      expect(cardVariables(markup)).toMatchObject({ '--cb-width': '1120px', '--cb-list': '380px', '--cb-preview': '512px', '--cb-scale': '0.875' })
      expect(markup).toContain('cb-scaled')
      windowStub().innerWidth = 800
      expect(cardVariables(bar({ commandBarSize: 's', commandBarWidthPercent: 50 }, { initial: ALONE }))).toMatchObject({ '--cb-scale': '0.875' })
    })

    it('draws « Auto » (46 % of the window, 1030 px of 2240) while no share is chosen (a profile that never chose, or a damaged value), the size zooming the text only', () => {
      windowStub().innerWidth = 2240
      for (const none of [0, 33, 'x' as never]) {
        const markup = bar({ commandBarSize: 'l', commandBarWidthPercent: none }, { initial: ALONE })
        expect(cardVariables(markup)).toMatchObject({ '--cb-width': '1030px', '--cb-scale': '1.1875' })
      }
    })

    it('never makes the card wider than 1200 px, « Auto » or a share chosen, and no narrower than 560 px in « Auto »', () => {
      windowStub().innerWidth = 6720
      expect(cardVariables(bar({}, { initial: ALONE }))).toMatchObject({ '--cb-width': '1200px' })
      expect(cardVariables(bar({ commandBarWidthPercent: 90 }, { initial: ALONE }))).toMatchObject({ '--cb-width': '1200px' })
      windowStub().innerWidth = 1000
      expect(cardVariables(bar({}, { initial: ALONE }))).toMatchObject({ '--cb-width': '560px' })
    })

    it('draws the preview column only from a card of 900 px (a window of about 1960 px in « Auto »), and never less than that', () => {
      windowStub().innerWidth = 1900
      expect(bar({}, { initial: 'https://exemple.org/page' })).not.toContain('class="cb-preview"')
      windowStub().innerWidth = 2000
      expect(bar({}, { initial: 'https://exemple.org/page' })).toContain('class="cb-preview"')
    })

    it('applies to the bar of a split view too, and leaves the Mini-fenêtre alone', () => {
      windowStub().innerWidth = 2240
      expect(cardVariables(bar({ commandBarSize: 'xl', commandBarWidthPercent: 50 }, { mode: 'split' }))).toMatchObject({ '--cb-width': '1120px', '--cb-scale': '1.45' })
      holder.snapshot = snapshotWith({ commandBarWidthPercent: 50 })
      const little = renderToStaticMarkup(createElement(CommandBar, { mode: 'current', initial: '', little: { id: 'little-1' } }))
      expect(little).not.toContain('--cb-scale')
      expect(little).not.toContain('cb-scaled')
    })
  })

  it('sets nothing on the card of the Mini-fenêtre, which fills its own window', () => {
    holder.snapshot = snapshotWith({ commandBarSize: 'xl', commandBarShape: 'wide' })
    const markup = renderToStaticMarkup(createElement(CommandBar, { mode: 'current', initial: '', little: { id: 'little-1' } }))
    expect(cardVariables(markup)).toBeNull()
    expect(markup).not.toContain('--cb-width')
  })

  it('leaves the Onglets mode (TabSearch) its own card, which sets none of the variables', () => {
    holder.snapshot = snapshotWith({ commandBarSize: 'xl', commandBarShape: 'wide' })
    const variables = cardVariables(renderToStaticMarkup(createElement(TabSearch)))
    // The card has a style of its own (its colours), and none of the size or of the shape.
    expect(variables).not.toBeNull()
    expect(Object.keys(variables!)).not.toEqual([])
    for (const name of ['--cb-width', '--cb-list', '--cb-preview']) expect(variables, name).not.toHaveProperty(name)
  })
})

describe('the style sheet of the command bar', () => {
  const rules = [...commandBarCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim().replace(/\s+/g, ' '), body: m[2]! }))
  /** The declarations of every rule whose selector matches (the same selector can be written again in a media query). */
  const rule = (selector: RegExp): string => rules.filter((r) => selector.test(r.selector)).map((r) => r.body).join(' ')

  it('has, for the card, the numbers of the size M and the balanced shape as defaults (the Onglets mode sets none)', () => {
    const card = rule(/^body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\)$/)
    expect(card).toContain('--cb-width: 640px;')
    expect(card).toContain('--cb-list: 380px;')
    expect(card).toContain('--cb-preview: 250px;')
    expect(rule(/^body:is\(\.overlay, \.little\) \.palette\.cb-wide$/)).toContain('--cb-width: 720px;')
  })

  it('zooms what the card holds, not the card, by --cb-scale (1 by default), and divides the room of the list by the zoom', () => {
    expect(rule(/^body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\)$/)).toContain('--cb-scale: 1;')
    expect(rule(/^body:is\(\.overlay, \.little\) \.palette\.cb-scaled:not\(\.cb-little\) > \*$/)).toContain('zoom: var(--cb-scale);')
    expect(rule(/\.palette\.cb-scaled:not\(\.cb-little\) \.results$/)).toContain('/ var(--cb-scale)')
  })

  it('draws the card opaque, on the surface and the shadow of the tokens, with a radius of 14 px (--r-feuille)', () => {
    const card = rule(/^body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\)$/)
    expect(card).toContain('background: var(--cb-fill, var(--surface));')
    expect(card).toContain('box-shadow: var(--ombre);')
    expect(card).toContain('border-radius: var(--r-feuille);')
  })

  it('draws the field 52 px high, its text at 16 px, and the lines 36 px high', () => {
    expect(rule(/\.palette:not\(\.cb-little\) \.palette-head$/)).toContain('height: 52px;')
    expect(rule(/\.palette:not\(\.cb-little\) \.palette-input$/)).toContain('font-size: 16px;')
    expect(rule(/\.palette:not\(\.cb-little\) \.results li$/)).toContain('min-height: 36px;')
  })

  it('reads the width, the list and the preview column from the variables', () => {
    expect(rule(/^body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\) \.results$/)).toContain('max-height: min(var(--cb-list), calc(100vh - var(--cb-top) - 210px))')
    expect(rule(/palette\.cb-wide:not\(\.cb-tabs\) \.cb-body$/)).toContain('grid-template-columns: minmax(0, 1fr) var(--cb-preview)')
    expect(commandBarCss).not.toMatch(/minmax\(0, 1fr\) 250px/)
    expect(commandBarCss).not.toMatch(/max-height: min\(380px/)
  })

  it('never lets the card beyond the window, whatever size is chosen', () => {
    const card = rule(/^body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\)$/)
    expect(card).toContain('width: min(var(--cb-width), calc(100% - var(--cb-page-l) - var(--cb-page-r) - 16px))')
    expect(card).toContain('max-height: calc(100% - var(--cb-top) - 16px)')
    // The list keeps the room under the card as its limit, at every size.
    expect(rule(/\.palette:not\(\.cb-little\) \.results$/)).toContain('calc(100vh - var(--cb-top) - 210px)')
  })

  it('centres the card of a split view like any other card, never pushed to an edge by a rule of its own', () => {
    // The corner-at-the-middle rule put a wide card (large size, wide shape) flush against the right edge of the window.
    expect(commandBarCss).not.toMatch(/\.palette\.cb-split[^{]*\{[^}]*\bleft:/)
    const card = rule(/^body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\)$/)
    expect(card).toContain('left: var(--cb-page-l)')
    expect(card).toContain('right: var(--cb-page-r)')
    expect(card).toContain('margin: 0 auto')
  })

  it('leaves the Mini-fenêtre alone: none of its rules reads a variable of the size', () => {
    const little = rules.filter((r) => /\.cb-little/.test(r.selector) && !/:not\(\.cb-little\)/.test(r.selector))
    expect(little.length).toBeGreaterThan(20)
    for (const { selector, body } of little) expect(`${selector}{${body}}`, selector).not.toMatch(/--cb-(width|list|preview)/)
  })

  it('draws the filters as text buttons of 26 px, in tokens, and does not let the row wrap', () => {
    const button = rule(/\.cb-genres button$/)
    expect(button).toContain('min-height: 26px;')
    expect(button).toContain('border: 0;')
    expect(button).toContain('background: transparent;')
    expect(rule(/\.cb-genres button\[aria-pressed='true'\]$/)).toMatch(/background: var\(--accent-doux\);[^}]*color: var\(--accent\);/)
    const row = rule(/\.palette \.cb-chips$/)
    expect(row).toContain('display: flex')
    expect(row).not.toContain('flex-wrap')
  })

  it('shows the sentence of a problem and hides a confirmation (it is said, not shown)', () => {
    expect(rule(/\.cb-clip-note\.problem$/)).toContain('color: var(--warn-ink)')
    expect(rule(/\.cb-clip-note:not\(\.problem\)$/)).toMatch(/clip: rect\(0 0 0 0\)/)
  })

  it('styles the filters by their own group, so that the other buttons of the row do not take the look of one that switches a genre on', () => {
    expect(commandBarCss).toMatch(/\.cb-genres button\[aria-pressed='true'\]/)
    expect(commandBarCss).not.toMatch(/\.cb-chips button/)
  })

  it('has no rule left for the buttons that were taken away', () => {
    expect(commandBarCss).not.toMatch(/\.cb-quick|\.cb-clip button|\.cb-clip \{/)
  })
})

describe('Settings › Barre de commandes › Apparence de la barre de commandes', () => {
  const draw = (patch: Partial<Settings> = {}): string => {
    vi.stubGlobal('location', { hash: '#navigation' })
    return renderToStaticMarkup(createElement(SettingsView, { snapshot: snapshotWith(patch), initialQuery: '' }))
  }
  // The options of the drop-down (ui/Select.tsx) named `label`, as « value:label », the chosen one marked with a star.
  const menu = (markup: string, label: string) => dropDown(markup, label)?.options ?? []
  const options = (list: ReturnType<typeof menu>) => list.map((o) => `${o.value}:${o.label}${o.selected ? '*' : ''}`)

  it('has a slider for the width as a share of the window beside the size: « Auto » while none is set, the share and « Rétablir » once it is', () => {
    const none = draw()
    expect(none).toContain('data-setting="commandBarWidthPercent"')
    expect(none).toContain('type="range" class="ui-scale-slider" aria-label="Largeur en pourcentage de la fenêtre" min="20" max="90" step="5"')
    expect(none).toContain('Auto')
    const set = draw({ commandBarWidthPercent: 65 })
    expect(set).toMatch(/>65\s%</)
    expect(set).not.toContain('Selon la taille')
    expect(set).toContain('Rétablir')
  })

  // The sizes are a segmented selector of letters (SPEC § 19.8): the group named `label`, its segments as « value:accessible name:letter », the chosen one starred.
  const segments = (markup: string, label: string): string[] => {
    const group = new RegExp(`role="radiogroup" aria-label="${label}"[^>]*>(.*?)</div>`).exec(markup)?.[1] ?? ''
    return [...group.matchAll(/<button[^>]*aria-checked="(true|false)"[^>]*aria-label="([^"]*)"[^>]*>([^<]*)</g)].map((m) => `${m[3]}:${m[2]}${m[1] === 'true' ? '*' : ''}`)
  }

  it('has a group of its own, with the five sizes as letters and a menu of the three shapes', () => {
    const markup = draw()
    expect(markup).toContain('<span class="pref-title">Apparence de la barre de commandes</span>')
    expect(markup).toContain('data-setting="commandBarSize"')
    expect(markup).toContain('data-setting="commandBarShape"')
    expect(segments(markup, 'Taille de la barre de commandes').map((o) => o.replace('*', ''))).toEqual(['S:Petite (S)', 'M:Moyenne (M)', 'L:Grande (L)', 'XL:Très grande (XL)', 'XXL:Immense (XXL)'])
    expect(options(menu(markup, 'Forme de la barre de commandes')).map((o) => o.replace('*', ''))).toEqual(['balanced:Équilibrée', 'wide:Large', 'tall:Haute'])
  })

  it('lists the options in the order of the model, so that a size added there is added here', () => {
    const markup = draw()
    expect(segments(markup, 'Taille de la barre de commandes').map((o) => o.split(':')[0])).toEqual(COMMAND_BAR_SIZES.map((size) => size.toUpperCase()))
    expect(options(menu(markup, 'Forme de la barre de commandes')).map((o) => o.split(':')[0])).toEqual([...COMMAND_BAR_SHAPES])
  })

  it('shows M and balanced for a new profile, and the choice that was made otherwise', () => {
    const fresh = draw()
    expect(segments(fresh, 'Taille de la barre de commandes').filter((o) => o.endsWith('*'))).toEqual(['M:Moyenne (M)*'])
    expect(options(menu(fresh, 'Forme de la barre de commandes')).filter((o) => o.endsWith('*'))).toEqual(['balanced:Équilibrée*'])
    for (const size of COMMAND_BAR_SIZES) expect(segments(draw({ commandBarSize: size }), 'Taille de la barre de commandes').filter((o) => o.endsWith('*')).map((o) => o.split(':')[0])).toEqual([size.toUpperCase()])
    for (const shape of COMMAND_BAR_SHAPES) expect(options(menu(draw({ commandBarShape: shape }), 'Forme de la barre de commandes')).filter((o) => o.endsWith('*')).map((o) => o.split(':')[0])).toEqual([shape])
  })

  it('says on the category (to a screen reader) and marks the row when the choice is not the default', () => {
    expect(draw()).not.toContain('pref-changed')
    const changed = draw({ commandBarSize: 'xl' })
    expect(changed).toContain('<span class="settings-cat-changed sr-only">1 réglage modifié</span>')
  })

  it('reads in English when the interface does', () => {
    setLanguage('en')
    const markup = draw()
    expect(markup).toContain('<span class="pref-title">Appearance of the command bar</span>')
    expect(segments(markup, 'Size of the command bar').map((o) => o.replace('*', ''))).toEqual(['S:Small (S)', 'M:Medium (M)', 'L:Large (L)', 'XL:Extra large (XL)', 'XXL:Huge (XXL)'])
    expect(options(menu(markup, 'Shape of the command bar')).map((o) => o.replace('*', ''))).toEqual(['balanced:Balanced', 'wide:Wide', 'tall:Tall'])
  })

  it('writes the choice as the word of the model, with nothing else', () => {
    const update = vi.fn()
    let tree: ReactNode = null
    const Probe = () => {
      tree = CommandBarSettings({ snapshot: snapshotWith(), update })
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    const choose = (label: string, value: string): void => {
      const field = elementsOf(tree).find((element) => (element.type === Select || element.type === Segmented) && element.props['label'] === label)
      expect(field, label).toBeDefined()
      ;(field!.props['onChange'] as (value: string) => void)(value)
    }
    for (const size of COMMAND_BAR_SIZES) {
      choose('Taille de la barre de commandes', size)
      expect(update).toHaveBeenLastCalledWith({ commandBarSize: size })
    }
    for (const shape of COMMAND_BAR_SHAPES) {
      choose('Forme de la barre de commandes', shape)
      expect(update).toHaveBeenLastCalledWith({ commandBarShape: shape })
    }
  })
})
