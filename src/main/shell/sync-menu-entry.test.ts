// Fichier › Importer et exporter › Synchronisation entre appareils… : the entry that opens the page of the synchronisation (the iPhone, and the folder shared by the computers of one person), the same
// on every system. The system is handed to the layer of the platform (`createPlatform`): no window is opened, nothing is started (AGENTS.md §1).

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import type { PlatformId } from '@shared/platform'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))

const playing = vi.hoisted(() => ({ id: 'darwin' as PlatformId }))
vi.mock('../platform', async (original) => {
  const real = await original<typeof import('../platform')>()
  return { ...real, currentPlatform: () => real.createPlatform(playing.id) }
})

const { buildMenu } = await import('./menu')

interface Item {
  label?: string
  role?: string
  enabled?: boolean
  click?: () => void
  submenu?: Item[]
}

function transferEntries(platform: PlatformId, options: { private?: boolean } = {}): { entries: Item[]; opened: OverlayRequest[] } {
  playing.id = platform
  const opened: OverlayRequest[] = []
  const browser = new Proxy(
    { openOverlay: (request: OverlayRequest) => void opened.push(request), menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>,
    { get: (target, prop: string) => (prop in target ? target[prop] : () => false) }
  )
  const actions = new Proxy({ windows: () => [], extensions: () => [], closedWindows: () => [], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) })
  const state = { ...createInitialState({ now: 0, newId: () => 'x' }), settings: defaultSettings() }
  const template = buildMenu(browser as never, { get: () => state } as never, actions as never, options) as unknown as Item[]
  return { entries: template.find((entry) => entry.label === t('menu.fichier'))?.submenu?.find((entry) => entry.label === t('menu.importer-et-exporter'))?.submenu ?? [], opened }
}

describe.each<PlatformId>(['darwin', 'win32', 'linux'])('Fichier › Importer et exporter on %s', (platform) => {
  it('has « Synchronisation entre appareils… », that opens the page of the synchronisation', () => {
    const { entries, opened } = transferEntries(platform)
    const entry = entries.find((item) => item.label === t('menu.synchronisation-entre-appareils'))
    expect(entry).toBeDefined()
    expect(entry!.enabled).not.toBe(false)
    entry!.click!()
    expect(opened).toEqual([{ panel: 'settings', pane: 'files', anchor: 'sync' }])
  })

  it('greys it out in a private window, which has no part in the synchronisation', () => {
    const entry = transferEntries(platform, { private: true }).entries.find((item) => item.label === t('menu.synchronisation-entre-appareils'))
    expect(entry?.enabled).toBe(false)
  })
})

describe('the file passed by hand between two Macs', () => {
  it('is in the menu of macOS only: its sentences say « ce Mac »', () => {
    const labels = (platform: PlatformId): Array<string | undefined> => transferEntries(platform).entries.map((item) => item.label)
    expect(labels('darwin')).toContain(t('menu.exporter-pour-un-autre-mac'))
    expect(labels('win32')).not.toContain(t('menu.exporter-pour-un-autre-mac'))
    expect(labels('linux')).not.toContain(t('menu.exporter-pour-un-autre-mac'))
  })
})
