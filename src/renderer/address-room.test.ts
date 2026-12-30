// @vitest-environment happy-dom
// The shield stays whole in the field of the address at every width, whatever else is in the field: the real bar is drawn for every set of marks, the
// `@container` rules of the sheet are applied to it for each width from the narrowest to 600 px, and what is left is added up. No layout runs in a test:
// the widths of the marks are those measured in a headless Chromium (the widest of the three languages), and the sum is checked against the same sweep there.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { defaultToolbarLayout, type ToolbarLayout } from '@shared/toolbar-layout'
import sheet from './toolbar.css?raw'
import density from './density-shape.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => holder.snapshot }))

import { Toolbar } from './Toolbar'

/** The width each mark takes in the field, in its two forms (with its words, then without). */
const WORDS = { chip: 144, insecure: 100 }
const MASK = 24
const ICON = 24
/** « 500 % », the widest mark of the zoom, rounded up. */
const ZOOM = 49
const GAP = 8
/** The two lines of the field and its padding, 8 px then 4 px. */
const [LINES, PADDING] = [2, 12]
const NARROWEST = 26

interface Rule { selector: string; body: string }
const css = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const rulesOf = (text: string): Rule[] => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }))
/** The `@container address` blocks of the sheet, in its order. */
const blocks = [...css.matchAll(/@container address \(max-width: (\d+)px\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => ({ max: Number(m[1]), rules: rulesOf(m[2]!) }))

interface Case { privateWindow: boolean; privateTab: boolean; zoom: boolean; key: boolean; secure: boolean; hidden: ToolbarLayout['hidden'] }
const both = [false, true]
const cases: Case[] = [[false, false], [true, false], [false, true]].flatMap(([privateWindow, privateTab]) =>
  both.flatMap((zoom) => both.flatMap((key) => both.flatMap((secure) => ([[], ['star'], ['link'], ['star', 'link']] as Array<ToolbarLayout['hidden']>).map((hidden) => ({ privateWindow: privateWindow!, privateTab: privateTab!, zoom, key, secure, hidden })))))
)

function fieldOf(c: Case): HTMLElement {
  let n = 0
  const state = createInitialState({ now: 1, newId: () => `id${++n}` })
  const current: TabItem = { id: 't', spaceId: 's', url: c.secure ? 'https://a.example/' : 'http://a.example/', title: 'Page', pinned: false, createdAt: 1, lastActiveAt: 2, ...(c.privateTab ? { private: true } : {}) }
  const runtime: RuntimeState = { tabs: {}, canGoBack: false, canGoForward: false }
  holder.snapshot = { state, runtime, extensions: [], downloads: [], platform: 'darwin', private: c.privateWindow, passwordOffer: c.key ? 't' : undefined }
  const layout = defaultToolbarLayout()
  document.documentElement.classList.toggle('private', c.privateWindow)
  document.body.innerHTML = renderToStaticMarkup(createElement(Toolbar, { space: { profileId: 'default' } as never, current, runtime, sidebarVisible: true, fullUrl: false, draggable: false, layout: { ...layout, hidden: [...layout.hidden, ...c.hidden] }, ...(c.zoom ? { zoomMark: '500 %' } : {}) }))
  return document.querySelector<HTMLElement>('.tb-address-inner')!
}

/** What the marks of the field need at each step of the sheet: from `from` px to `to` px, the same rules hold, so the narrowest width of the step is the one to look at. */
function steps(field: HTMLElement): Array<{ from: number; need: number; shield: boolean }> {
  const isPrivate = document.documentElement.classList.contains('private')
  const marks = [...field.children].filter((mark) => !mark.classList.contains('tb-url') && (!mark.classList.contains('tb-chip') || isPrivate || mark.classList.contains('on')))
  const words = field.querySelector('.tb-insecure')
  return [NARROWEST, ...blocks.map((block) => block.max + 1)].filter((from) => from <= 600).map((from) => {
    const on = blocks.filter((block) => from <= block.max).flatMap((block) => block.rules)
    const said = (mark: Element): string => on.filter((rule) => mark.matches(rule.selector)).map((rule) => rule.body).join(' ')
    const drawn = marks.filter((mark) => !/display: none|position: absolute/.test(said(mark)))
    const width = (mark: Element): number => {
      if (mark.classList.contains('tb-chip')) return said(mark).includes('font-size: 0') ? MASK : WORDS.chip
      if (mark.classList.contains('tb-zoom')) return ZOOM
      return mark.matches('[data-insecure]') && words && !said(words).includes('position: absolute') ? WORDS.insecure : ICON
    }
    const tight = said(field).includes('gap: 0; padding: 0;')
    // Every mark has a gap between it and the address, which can shrink to nothing.
    return { from, need: LINES + (tight ? 0 : PADDING) + drawn.reduce((sum, mark) => sum + width(mark) + (tight ? 0 : GAP), 0), shield: drawn.some((mark) => mark.classList.contains('tb-control')) }
  })
}

afterEach(() => {
  document.documentElement.classList.remove('private')
  document.body.innerHTML = ''
})

describe('the room of the shield in the field of the address', () => {
  it('reads the rules of the sheet', () => {
    expect(blocks.length).toBeGreaterThan(8)
    expect(cases).toHaveLength(96)
  })

  it.each(cases)('is kept at every width: $privateWindow $privateTab zoom $zoom key $key https $secure without $hidden', (c) => {
    const field = fieldOf(c)
    expect([field.querySelector('.tb-zoom') !== null, field.querySelector('.tb-key') !== null]).toEqual([c.zoom, c.key])
    for (const { from, need, shield } of steps(field)) {
      expect(shield, `the shield in a field of ${from} px`).toBe(true)
      expect(need, `what a field of ${from} px holds`).toBeLessThanOrEqual(from)
      // While a mark that can give way is there, the address is not squeezed to nothing for it.
      if (from > 110) expect(from - need, `the address in a field of ${from} px`).toBeGreaterThanOrEqual(16)
    }
  })

  it('has a field that is never narrower than the shield, unless the buttons of the system put the whole field away', () => {
    expect(css).toContain(`:root:not([data-controls='overlay']) .tb-address { min-width: ${NARROWEST}px; }`)
  })

  it('is not put out by the bar, which gives up its first buttons instead', () => {
    const bar = [...css.matchAll(/@container toolbar \(max-width: (\d+)px\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].flatMap((m) => rulesOf(m[2]!).map((rule) => ({ ...rule, max: Number(m[1]) })))
    expect(bar.filter((rule) => rule.selector.includes('.tb-control'))).toEqual([])
    const gone = (selector: string): number | undefined => bar.find((rule) => rule.selector === selector && rule.body.includes('display: none'))?.max
    expect(gone('.tb-left .tb-button:not(:first-child)')).toBe(220)
    expect(gone('.tb-left')).toBe(122)
    expect(gone('.tb-right:has(.tb-extensions) .tb-actions')).toBe(395)
  })

  // The density gives the buttons of the bar 24 or 32 px: the shield of 32 px was cut by the field, and « Non sécurisé » ran out of its button of 24 px.
  it('does not follow the density of the interface', () => {
    expect(density).toContain(':root[data-density] .page-toolbar .tb-button:not(.tb-control) { width: var(--d-button); height: var(--d-button); }')
  })
})
