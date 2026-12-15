// The private look, to markup: the label « Navigation privée » (with the mask) of the address field is lit for a private tab. Whether it shows in a private window is the style
// sheet's rule (`html.private`), which a test without a browser cannot draw: the sheet is read as text, as stylesheets.test.ts does.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import toolbarCss from './toolbar.css?raw'
import { Toolbar } from './Toolbar'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {} })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://notes.local/reunion', title: 'Notes', pinned: false, createdAt: 1, lastActiveAt: 2 }
const runtime: RuntimeState = { tabs: { a: { loading: false, audible: false, muted: false, awake: true } }, canGoBack: false, canGoForward: false }
const bar = (current: TabItem): string =>
  renderToStaticMarkup(createElement(Toolbar, { space: { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never, current, runtime, sidebarVisible: true, fullUrl: false, draggable: false, canSplit: true }))

/** The classes of the label « Navigation privée » of the bar. */
const chipClasses = (markup: string): string[] => (/<span class="(tb-chip[^"]*)">/.exec(markup)?.[1] ?? '').split(/\s+/).filter(Boolean)
/** The label itself: the mask, then the words. */
const chipOf = (markup: string): string => /<span class="tb-chip[^"]*">([\s\S]*?)<\/span>(?=<)/.exec(markup)?.[1] ?? ''

describe('the label « Navigation privée »', () => {
  it('is lit on a private tab and left to the private window\'s own rule on any other', () => {
    expect(chipClasses(bar({ ...tab, private: true }))).toEqual(['tb-chip', 'on'])
    expect(chipClasses(bar(tab))).toEqual(['tb-chip'])
  })

  it('says « Navigation privée » in words, after the mask, and in English too (not a dot, not « Privé » alone)', () => {
    const chip = chipOf(bar({ ...tab, private: true }))
    expect(chip.endsWith('Navigation privée')).toBe(true)
    expect(chip.startsWith('<span class="lu-icon" data-size="16"><svg')).toBe(true)
    setLanguage('en')
    expect(chipOf(bar({ ...tab, private: true })).endsWith('Private browsing')).toBe(true)
  })

  it('comes before the address in the field', () => {
    const markup = bar({ ...tab, private: true })
    expect(markup.indexOf('class="tb-chip on"')).toBeGreaterThan(-1)
    expect(markup.indexOf('class="tb-chip on"')).toBeLessThan(markup.indexOf('class="tb-url"'))
  })

  it('is hidden by default and shown by a private window or a lit chip', () => {
    expect(toolbarCss).toMatch(/\.tb-chip \{ display: none;/)
    expect(toolbarCss).toContain('html.private .tb-chip, .tb-chip.on { display: inline-flex; }')
  })
})
