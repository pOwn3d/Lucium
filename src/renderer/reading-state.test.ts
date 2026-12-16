// @vitest-environment happy-dom
// What the reading of a page shows: time, progress and « Tout marquer comme lu » in « Lire plus tard », new items of a live folder,
// « Ouvrir l’espace importé » at the end of an import.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { Folder } from '@shared/model'
import type { LiveFolder } from '@shared/live-folders'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, actions: [] as unknown[], closed: 0, report: null as unknown }))
vi.mock('./api', () => {
  // One object for the whole run: the sheet reads the browsers again when it changes.
  const bridge = {
    dispatch: (action: unknown) => void holder.actions.push(action),
    closeOverlay: () => void holder.closed++,
    importSources: async () => [{ id: 's', name: 'Autre', blurb: '', categories: ['sidebar'], profiles: [] }],
    importPreview: async () => ({ ok: true, token: 'p', message: 'm', bookmarks: 1, folders: 0, history: 0, skipped: 0 }),
    importCommit: async () => holder.report
  }
  return { api: () => bridge, useSnapshot: () => holder.snapshot }
})

import { ImportSheet } from './ImportSheet'
import { LiveItems } from './LiveRows'
import { ReadLater } from './ReadLater'

let mounted: Mounted | null = null
const base = createInitialState({ now: 1, newId: () => 'id' })
beforeEach(() => {
  setLanguage('fr')
  holder.actions = []
  holder.closed = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('« Lire plus tard »', () => {
  const show = (): HTMLElement => {
    const page = (id: string, over: object) => ({ id, url: `https://exemple.fr/${id}`, title: id, savedAt: 1, ...over })
    holder.snapshot = { state: { ...base, readLater: [page('a', { minutes: 6 }), page('b', { progress: 40 }), page('c', { read: true, progress: 100 })] } }
    mounted = mount(createElement(ReadLater))
    return mounted.container
  }
  const row = (c: HTMLElement, id: string): string => c.querySelector(`[data-id="${id}"]`)!.textContent!.replace(/\s/g, ' ')

  it('says the reading time, how far a page was read, and that it is read', () => {
    const c = show()
    expect(row(c, 'a')).toContain('6 min de lecture')
    expect(row(c, 'a')).toContain('Ajouté')
    expect(row(c, 'b')).toContain('Lu à 40 %')
    expect(row(c, 'c')).not.toContain('Ajouté')
    expect(row(c, 'c')).toMatch(/Lu(?! à)/)
  })

  it('has « Tout marquer comme lu », which removes nothing', async () => {
    await click(show().querySelector('[data-action="mark-all-read"]')!)
    expect(holder.actions).toEqual([{ type: 'readlater/mark-all-read' }])
  })
})

describe('the items of a live folder', () => {
  const live: LiveFolder = { source: { kind: 'feed', url: 'https://b.example/feed' }, items: [{ title: 'Neuf', url: 'https://b.example/1', unread: true }, { title: 'Vu', url: 'https://b.example/2' }], checkedAt: 1 }
  const folder = { id: 'f', spaceId: 's', name: 'Journal', collapsed: false, live } as Folder & { live: LiveFolder }

  it('stand in bold with a dot while new, and are marked read when opened', async () => {
    mounted = mount(createElement(LiveItems, { folder }))
    const [fresh, seen] = [...mounted.container.querySelectorAll('.live-item')]
    expect([fresh!.classList.contains('unread'), seen!.classList.contains('read')]).toEqual([true, true])
    expect(fresh!.querySelector('.live-dot')).not.toBeNull()
    expect(fresh!.querySelector('button')!.getAttribute('aria-label')).toContain('Non lu')
    await click(fresh!)
    expect(holder.actions).toEqual([{ type: 'livefolder/read', id: 'f', url: 'https://b.example/1' }, { type: 'tab/open', url: 'https://b.example/1' }])
  })
})

describe('the end of an import', () => {
  const finish = async (spaceId: string | undefined): Promise<HTMLElement> => {
    holder.snapshot = { state: base }
    holder.report = { ok: true, message: 'fait', bookmarks: 1, folders: 0, history: 0, skipped: 0, ...(spaceId ? { spaceId } : {}) }
    mounted = mount(createElement(ImportSheet))
    const c = mounted.container
    await act(async () => {})
    await click(c.querySelector('input[type="radio"]')!)
    await click(c.querySelector('.lu-btn.primary')!)
    await click(c.querySelector('.lu-btn.primary')!)
    return c
  }

  it('offers to open the imported space, and goes there', async () => {
    const c = await finish(base.spaces[0]!.id)
    await click(c.querySelector('[data-action="open-space"]')!)
    expect(holder.actions).toEqual([{ type: 'space/select', id: base.spaces[0]!.id }])
    expect(holder.closed).toBe(1)
  })

  it('offers nothing when no space received the import', async () => {
    const c = await finish(undefined)
    expect(c.querySelector('[data-action="open-space"]')).toBeNull()
  })
})
