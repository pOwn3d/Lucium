import { describe, expect, it } from 'vitest'
import { cleanToolbarLayout, defaultToolbarLayout, isDefaultToolbarLayout, showButton } from './toolbar-layout'
import { placeSlot } from './toolbar-drag'
import { createInitialState, restoredState } from './sidebar-state'
import { reduce } from './sidebar'
import type { Settings } from './model-settings'

let n = 0
const ctx = { now: 1000, newId: () => `id${++n}` }

describe('the layout of the toolbar', () => {
  it('is by default navigation, the address and « Extensions »: the rest waits in the palette', () => {
    expect(createInitialState(ctx).settings.toolbarLayout).toEqual({ order: ['nav', 'reload', 'purge', 'address', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'], hidden: ['purge', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] })
  })

  it('gives a bar saved before « Vider le cache du site et actualiser » existed that button, beside « Actualiser »', () => {
    expect(cleanToolbarLayout({ order: ['nav', 'address', 'reload', 'site', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'], hidden: [] }).order).toEqual(['nav', 'address', 'reload', 'purge', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
  })

  it('leaves in the palette what an arranged bar saved long ago never had: no update adds a button that is hidden by default', () => {
    const before = cleanToolbarLayout({ order: ['nav', 'address', 'reload', 'purge', 'site', 'extensions'], hidden: ['link'] })
    expect(before.order).toEqual(['nav', 'address', 'downloads', 'reload', 'purge', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
    expect(before.hidden).toEqual(['link', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
    // Nothing is taken from a button the person added since: read again, the layout stays as it is.
    const added = showButton(before, 'share', true)
    expect(added.hidden).not.toContain('share')
    expect(cleanToolbarLayout(JSON.parse(JSON.stringify(added)))).toEqual(added)
  })

  it('hides and shows a button, and knows when it is back to the default', () => {
    const hidden = showButton(defaultToolbarLayout(), 'link', false)
    expect(hidden.hidden).toEqual(['purge', 'link', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
    expect(isDefaultToolbarLayout(hidden)).toBe(false)
    expect(isDefaultToolbarLayout(showButton(hidden, 'link', true))).toBe(true)
  })

  it('cleans what is unknown, repeated or missing, and refuses to hide the address or the arrows', () => {
    expect(cleanToolbarLayout({ order: ['extensions', 'ghost', 'extensions', 'nav'], hidden: ['address', 'nav', 'link', 7] })).toEqual({
      order: ['extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share', 'nav', 'reload', 'purge', 'address', 'downloads'],
      hidden: ['purge', 'link', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']
    })
    for (const raw of [undefined, null, 'x', 12, { order: 'nav', hidden: {} }]) expect(cleanToolbarLayout(raw)).toEqual(defaultToolbarLayout())
  })

  it('is kept by the reducer, survives the file and leaves the other settings', () => {
    const before = createInitialState(ctx)
    const changed = reduce(before, { type: 'settings/update', patch: { toolbarLayout: placeSlot(before.settings.toolbarLayout, 'reload', 'address'), fullUrlInToolbar: true } }, ctx)
    const read = restoredState(JSON.parse(JSON.stringify(changed)))!
    expect(read.settings.toolbarLayout.order).toEqual(['nav', 'purge', 'reload', 'address', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
    expect(read.settings.fullUrlInToolbar).toBe(true)
  })

  it('is cleaned by the reducer when the interface sends a corrupted value', () => {
    const before = createInitialState(ctx)
    const patch = { toolbarLayout: { order: ['ghost'], hidden: ['address', 'site'] } } as unknown as Partial<Settings>
    const after = reduce(before, { type: 'settings/update', patch }, ctx)
    expect(after.settings.toolbarLayout).toEqual({ order: defaultToolbarLayout().order, hidden: ['purge', 'site', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] })
  })
})
