// The bar saved by a version before the UI proposals of 24 December still has the button of the site as a slot of its own. One never arranged takes
// the new bar; one the person arranged keeps their choices. The same mark turns the strip under local sites off once.

import { describe, expect, it } from 'vitest'
import { createInitialState, normalize } from './sidebar-state'
import { cleanToolbarLayout, defaultToolbarLayout, TOOLBAR_SLOTS } from './toolbar-layout'
import type { SidebarState } from './model'

const ctx = { now: 1, newId: () => 'id' }
const OLD_ORDER = ['nav', 'reload', 'purge', 'address', 'site', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']
const OLD_HIDDEN = ['reader', 'floating', 'translate', 'annotate', 'share']

const saved = (settings: Record<string, unknown>): SidebarState => {
  const base = createInitialState(ctx)
  return normalize({ ...base, settings: { ...base.settings, ...settings } } as SidebarState)
}

describe('a bar saved before', () => {
  it('has no slot for the button of the site any more: it lives in the field', () => {
    expect(TOOLBAR_SLOTS as readonly string[]).not.toContain('site')
    expect(defaultToolbarLayout().hidden).toEqual(['purge', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
  })

  it('takes the new bar when it was never arranged, the oldest ones included', () => {
    expect(cleanToolbarLayout({ order: OLD_ORDER, hidden: OLD_HIDDEN })).toEqual(defaultToolbarLayout())
    expect(cleanToolbarLayout({ order: ['nav', 'address', 'site', 'extensions'].flatMap((slot) => (slot === 'address' ? ['reload', 'purge', 'address'] : [slot])), hidden: [] })).toEqual(defaultToolbarLayout())
  })

  it.each([
    ['moved a button', { order: ['nav', 'purge', 'reload', ...OLD_ORDER.slice(3)], hidden: OLD_HIDDEN }],
    ['hid one', { order: OLD_ORDER, hidden: [...OLD_HIDDEN, 'site'] }],
    ['added one', { order: OLD_ORDER, hidden: OLD_HIDDEN.filter((button) => button !== 'reader') }]
  ])('keeps the choices of a person who %s', (_what, layout) => {
    const read = cleanToolbarLayout(layout)
    expect(read.hidden).toEqual(expect.arrayContaining(layout.hidden))
    for (const button of ['purge', 'capture', 'split'] as const) expect(read.hidden.includes(button), button).toBe(false)
    expect(read.order).not.toContain('site')
  })

  it('turns the strip under local sites off, once: turned on again afterwards, it stays on', () => {
    const first = saved({ localSiteStrip: true, toolbarLayout: { order: OLD_ORDER, hidden: OLD_HIDDEN } })
    expect(first.settings.localSiteStrip).toBe(false)
    const again = normalize({ ...first, settings: { ...first.settings, localSiteStrip: true } })
    expect(again.settings.localSiteStrip).toBe(true)
  })

  it('keeps the suggestions a profile already had: only a new profile starts without them', () => {
    expect(saved({ searchSuggestions: true, toolbarLayout: { order: OLD_ORDER, hidden: OLD_HIDDEN } }).settings.searchSuggestions).toBe(true)
  })
})

describe('a new profile', () => {
  it('has no strip under local sites', () => {
    expect(createInitialState(ctx).settings.localSiteStrip).toBe(false)
  })
})
