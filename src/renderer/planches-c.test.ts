// @vitest-environment happy-dom
// What the design planches C add to the remaining surfaces: the « ⋯ » of a row, the report of an import, and the places kept for what Lucium
// does not hold yet (unread articles, « Essayer », reading time), which must draw no control while nothing gives them.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ImportReport } from '@shared/import-sources'
import type { LiveFolder } from '@shared/live-folders'
import type { Folder } from '@shared/model'
import { libraryIcon } from './FileLibrary'
import { ImportSheet, importOutcomes } from './ImportSheet'
import { LiveItems } from './LiveRows'
import { RowMore } from './ui/RowMore'
import { button, click, installBridge, mount, settle, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
const draw = (element: Parameters<typeof mount>[0]): HTMLElement => (mounted = mount(element)).container
const key = (target: Element, name: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  act(() => void target.dispatchEvent(event))
  return event
}
const report = (patch: Partial<ImportReport>): ImportReport => ({ ok: true, message: 'ok', bookmarks: 0, folders: 0, history: 0, skipped: 0, ...patch })

beforeEach(() => {
  setLanguage('fr')
  // The « ⋯ » has a bubble, which the keyboard's focus shows at once through the bridge.
  installBridge({})
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the « ⋯ » of a row', () => {
  const row = () => createElement(RowMore, { label: 'Actions de la page', children: [createElement('button', { key: 'a', type: 'button' }, 'Un'), createElement('button', { key: 'b', type: 'button' }, 'Deux')] })

  it('keeps its actions in the document, closed until asked, and closes on a choice or on a click outside', async () => {
    const container = draw(row())
    const card = container.querySelector('.lu-more-card')!
    const more = container.querySelector('[data-action="more"]')!
    expect(card.querySelectorAll('button')).toHaveLength(2)
    expect(card.hasAttribute('hidden')).toBe(true)
    await click(more)
    expect([card.hasAttribute('hidden'), more.getAttribute('aria-expanded')]).toEqual([false, 'true'])
    await click(card.querySelector('button')!)
    expect(card.hasAttribute('hidden')).toBe(true)
    await click(more)
    act(() => void document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(card.hasAttribute('hidden')).toBe(true)
  })

  it('takes Escape and the arrows for itself while open: the sheet around it stays', async () => {
    const container = draw(row())
    const heard = vi.fn()
    container.addEventListener('keydown', heard)
    const more = container.querySelector<HTMLElement>('[data-action="more"]')!
    await click(more)
    const [first, second] = [...container.querySelectorAll<HTMLElement>('.lu-more-card button')]
    first!.focus()
    expect(key(first!, 'ArrowDown').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(second)
    expect(key(second!, 'Escape').defaultPrevented).toBe(true)
    expect(container.querySelector('.lu-more-card')!.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(more)
    // React listens at the root of the tree it draws, which is this container: what it stops does not go further than the container.
    const outer = vi.fn()
    document.body.addEventListener('keydown', outer)
    await click(more)
    key(container.querySelector('.lu-more-card button')!, 'Escape')
    expect(outer).not.toHaveBeenCalled()
    document.body.removeEventListener('keydown', outer)
  })
})

describe('the icon of a file of the library', () => {
  it('tells a screenshot, a Markdown file, a document and any other file apart', () => {
    expect(libraryIcon({ kind: 'capture', name: 'a.png' })).toBe('capture')
    expect(libraryIcon({ kind: 'download', name: 'NOTES.MD' })).toBe('markdown')
    expect(libraryIcon({ kind: 'export', name: 'signets.html' })).toBe('document')
    expect(libraryIcon({ kind: 'download', name: 'a.zip' })).toBe('file')
  })
})

describe('the report of an import', () => {
  it('has one line for each thing that came in, and a warning for what was left aside', () => {
    expect(importOutcomes(report({}))).toEqual([])
    const lines = importOutcomes(report({ bookmarks: 2, history: 1, skipped: 1, overLimit: 2 }))
    expect(lines.map((line) => [line.key, line.warn ?? false])).toEqual([['bookmarks', false], ['history', false], ['aside', true]])
    expect(lines.at(-1)!.text).toContain('3')
  })

  it('says it is done and leads back to the choices for another import', async () => {
    installBridge({
      importSources: async () => [{ id: 'chrome', name: 'Google Chrome', blurb: 'Signets', categories: ['bookmarks'], profiles: [], found: true }],
      importPreview: async () => report({ token: 'k', bookmarks: 2 }),
      importCommit: async () => report({ undoToken: 'u', bookmarks: 2 })
    })
    const container = draw(createElement(ImportSheet))
    await settle()
    await click(container.querySelector('input[name="import-source"]')!)
    await click(button(container, t('import-sheet.importer')))
    await click(button(container, t('import-sheet.confirmer-l-import')))
    expect(container.querySelector('.import-done')).not.toBeNull()
    expect(container.querySelector('input[name="import-source"]')).toBeNull()
    // No space is named by the report yet: no « Ouvrir l’espace importé ».
    expect(container.querySelector('[data-action="open-space"]')).toBeNull()
    await click(button(container, t('import-sheet.autre-import')))
    expect(container.querySelector('input[name="import-source"]')).not.toBeNull()
    expect(container.querySelector('.import-done')).toBeNull()
  })
})

describe('the articles of a live folder', () => {
  const items = [{ title: 'Un', url: 'https://blog.example/1' }, { title: 'Deux', url: 'https://blog.example/2' }]
  const folder = { id: 'f1', spaceId: 's1', name: 'Blog', collapsed: false, live: { source: { kind: 'feed', url: 'https://blog.example/feed.xml' }, items } } as unknown as Folder & { live: LiveFolder }
  const rows = (container: HTMLElement): string[] => [...container.querySelectorAll('.live-item')].map((row) => row.className)

  it('are read unless a look brought them: no dot, no weight', () => {
    installBridge({})
    expect(rows(draw(createElement(LiveItems, { folder })))).toEqual(['tab live-item read', 'tab live-item read'])
  })

  it('stand apart while new, with a dot as well as the weight', () => {
    installBridge({})
    const fresh = { ...folder, live: { ...folder.live, items: [items[0]!, { ...items[1]!, unread: true as const }] } }
    const container = draw(createElement(LiveItems, { folder: fresh }))
    expect(rows(container)).toEqual(['tab live-item read', 'tab live-item unread'])
    expect(container.querySelectorAll('.live-dot')).toHaveLength(1)
  })
})
