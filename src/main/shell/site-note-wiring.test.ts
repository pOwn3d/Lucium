// The page that finishes loading calls the reminder of the notes of its site: the real methods of the class Browser on a stand-in, a real notes file.

import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { configureNotes, notesFile } from '../notes-store'
import { tempDir } from '../temp-dir'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function loaded(shownTabId: string, patch: Record<string, unknown> = { loading: false }) {
  configureNotes(join(tempDir('lucium-site-wiring-'), 'notes.json'))
  notesFile()!.create('Le code', { kind: 'site', host: 'example.com' })
  const state = { tabs: [{ id: 't1', url: 'https://example.com/a', title: 'A', spaceId: 's', pinned: false, createdAt: 1, lastActiveAt: 1 }], settings: { notes: true, notesSiteReminder: true, tabStateBadges: false, siteUnreadOff: [] as string[], forgetUnusedPermissionsDays: 0 } }
  const showToast = vi.fn()
  const openOverlay = vi.fn()
  const fake = fakeBrowser({
    store: { get: () => state, dispatch: vi.fn() },
    isPrivate: () => false,
    runtime: { canGoBack: false, canGoForward: false, tabs: {} },
    pages: new Map([['t1', { showsError: () => false }]]),
    visible: new Set<string>(),
    colorUnread: new Set<string>(),
    frozen: new Set<string>(),
    committed: new Set<string>(),
    loadEnds: new Map(),
    autoReloader: null,
    shownTabId,
    toast: null,
    remindedNoteSites: new Set<string>(),
    historyOf: () => ({ record: vi.fn(), retitle: vi.fn() }),
    indexingOn: () => false,
    discoverSearch: vi.fn(),
    publish: vi.fn(),
    refreshPageColor: vi.fn(async () => undefined),
    remindNotesOfSite: shell['remindNotesOfSite'],
    showToast,
    openOverlay
  })
  shell['handlePageUpdate']!.call(fake.self, 't1', patch)
  return { showToast, openOverlay }
}

describe('a page that finishes loading', () => {
  it('on screen, on a site that has a note, says so, with the way to the notes', () => {
    const { showToast, openOverlay } = loaded('t1')
    expect(showToast).toHaveBeenCalledOnce()
    ;(showToast.mock.calls[0]![1] as { run: () => void }).run()
    expect(openOverlay).toHaveBeenCalledWith({ panel: 'notes' })
  })

  it('off screen, or still loading, says nothing', () => {
    expect(loaded('autre').showToast).not.toHaveBeenCalled()
    expect(loaded('t1', { loading: true }).showToast).not.toHaveBeenCalled()
  })
})
