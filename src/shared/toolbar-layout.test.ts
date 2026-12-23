import { describe, expect, it } from 'vitest'
import { cleanToolbarLayout, defaultToolbarLayout, isDefaultToolbarLayout, moveSlot, showButton } from './toolbar-layout'
import { createInitialState, restoredState } from './sidebar-state'
import { reduce } from './sidebar'
import type { Settings } from './model-settings'

let n = 0
const ctx = { now: 1000, newId: () => `id${++n}` }

describe('the layout of the toolbar', () => {
  it('is by default the bar as it comes: every button, in the order of today', () => {
    expect(createInitialState(ctx).settings.toolbarLayout).toEqual({ order: ['nav', 'reload', 'purge', 'address', 'site', 'extensions'], hidden: [] })
  })

  it('gives a bar saved before « Vider le cache du site et recharger » existed that button, beside « Actualiser »', () => {
    expect(cleanToolbarLayout({ order: ['nav', 'address', 'reload', 'site', 'extensions'], hidden: [] }).order).toEqual(['nav', 'address', 'reload', 'purge', 'site', 'extensions'])
  })

  it('moves a button one step, past the address too, and stays put at an end', () => {
    const once = moveSlot(defaultToolbarLayout(), 'site', -1)
    expect(once.order).toEqual(['nav', 'reload', 'purge', 'site', 'address', 'extensions'])
    const end = defaultToolbarLayout()
    expect(moveSlot(end, 'extensions', 1)).toBe(end)
  })

  it('never moves the arrows or the address', () => {
    const layout = defaultToolbarLayout()
    expect(moveSlot(layout, 'address', -1)).toBe(layout)
    expect(moveSlot(layout, 'nav', 1)).toBe(layout)
  })

  it('hides and shows a button, and knows when it is back to the default', () => {
    const hidden = showButton(defaultToolbarLayout(), 'link', false)
    expect(hidden.hidden).toEqual(['link'])
    expect(isDefaultToolbarLayout(hidden)).toBe(false)
    expect(isDefaultToolbarLayout(showButton(hidden, 'link', true))).toBe(true)
  })

  it('cleans what is unknown, repeated or missing, and refuses to hide the address or the arrows', () => {
    expect(cleanToolbarLayout({ order: ['site', 'ghost', 'site', 'nav'], hidden: ['address', 'nav', 'link', 7] })).toEqual({
      order: ['site', 'extensions', 'nav', 'reload', 'purge', 'address'],
      hidden: ['link']
    })
    for (const raw of [undefined, null, 'x', 12, { order: 'nav', hidden: {} }]) expect(cleanToolbarLayout(raw)).toEqual(defaultToolbarLayout())
  })

  it('is kept by the reducer, survives the file and leaves the other settings', () => {
    const before = createInitialState(ctx)
    const changed = reduce(before, { type: 'settings/update', patch: { toolbarLayout: moveSlot(before.settings.toolbarLayout, 'reload', 1), fullUrlInToolbar: true } }, ctx)
    const read = restoredState(JSON.parse(JSON.stringify(changed)))!
    expect(read.settings.toolbarLayout.order).toEqual(['nav', 'purge', 'reload', 'address', 'site', 'extensions'])
    expect(read.settings.fullUrlInToolbar).toBe(true)
  })

  it('is cleaned by the reducer when the interface sends a corrupted value', () => {
    const before = createInitialState(ctx)
    const patch = { toolbarLayout: { order: ['ghost'], hidden: ['address', 'site'] } } as unknown as Partial<Settings>
    const after = reduce(before, { type: 'settings/update', patch }, ctx)
    expect(after.settings.toolbarLayout).toEqual({ order: defaultToolbarLayout().order, hidden: ['site'] })
  })
})
