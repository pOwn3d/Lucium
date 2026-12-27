// @vitest-environment happy-dom
// The sheets and panels of the UI/UX review: what each one now shows and does, mounted.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t, tp } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { countText, type ImportReport, type ImportSourceInfo } from '@shared/import-sources'
import type { HistoryEntry } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { AutoReloadPanel } from './AutoReloadPanel'
import { FileLibrary } from './FileLibrary'
import { ImportSheet } from './ImportSheet'
import { NoticesView } from './NoticesPanel'
import { HistoryView } from './ManagePanels'
import { PasswordsPanel } from './PasswordsPanel'
import { WorkViewList } from './WorkViewList'
import { button, click, installBridge, mount, settle, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const NOON = new Date(2026, 11, 26, 12, 0).getTime()

describe('the history, gathered by site', () => {
  const page = (url: string, minutes: number): HistoryEntry => ({ url, title: url, visitCount: 1, lastVisitAt: NOON - minutes * 60_000 })
  const rows = [page('https://a.example/1', 0), page('https://b.example/', 1), page('https://a.example/2', 60)]

  it('shows one line for the visits of a site, and its pages once it is opened', async () => {
    mounted = mount(createElement(HistoryView, { list: { alive: rows, filter: 'all', rows }, query: '', now: NOON, onOpen: () => undefined, onForget: () => undefined }))
    const lines = () => [...mounted!.container.querySelectorAll<HTMLElement>('.lp-main')]
    expect(lines().map((line) => line.querySelector('.lp-title')!.textContent)).toEqual(['a.example', 'https://b.example/'])
    expect(lines()[0]!.textContent).toContain(tp('manage-panels.visites', 2))
    await click(lines()[0]!)
    expect(lines().map((line) => line.querySelector('.lp-title')!.textContent)).toEqual(['a.example', 'https://a.example/1', 'https://a.example/2', 'https://b.example/'])
  })
})

describe('the vault', () => {
  const row = (id: string, patch: object) => ({ id, origin: `https://${id}.example`, host: `${id}.example`, username: id, weak: false, reused: false, totp: false, ...patch })
  const view = { enabled: true, vault: 'unlocked', entries: [row('fine', {}), row('weak', { weak: true }), row('twice', { reused: true })], retryInMs: 0, touchId: { enabled: false, available: false, installed: false }, page: null }

  it('counts the passwords to change and narrows the list to them, and keeps the files and the vault under « ⋯ »', async () => {
    installBridge({ passwords: async () => ({ ok: true, view }) })
    mounted = mount(createElement(PasswordsPanel))
    await settle()
    const { container } = mounted
    const hosts = () => [...container.querySelectorAll('.passwords-host')].map((one) => one.textContent)
    expect(container.querySelector('.passwords-risk')!.textContent).toContain(tp('passwords-panel.a-changer', 2))
    await click(container.querySelector('[data-action="risky"]')!)
    expect(hosts()).toEqual(['weak.example', 'twice.example'])
    expect(container.querySelector('.lu-sheet-head [data-action="section-files"]')).not.toBeNull()
    expect(container.querySelector('.lu-sheet-head [data-action="section-vault"]')).not.toBeNull()
  })

  it('opens the entry from its pill', async () => {
    installBridge({ passwords: async () => ({ ok: true, view }) })
    mounted = mount(createElement(PasswordsPanel))
    await settle()
    const line = mounted.container.querySelectorAll('.passwords-row')[1]!
    await click(line.querySelector('button.passwords-flag')!)
    expect(line.querySelector('[data-action="more"]')!.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('the automatic reload', () => {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://site.example/' }, ctx)
  const tabId = state.tabs.at(-1)!.id

  it('proposes durations, reloads only the tab on screen unless told otherwise, and says what the button will do', async () => {
    const dispatch = vi.fn(async () => undefined)
    installBridge({ getSnapshot: async () => ({ state }) as unknown as UiSnapshot, dispatch, closeOverlay: () => undefined })
    mounted = mount(createElement(AutoReloadPanel, { tabId }))
    await settle()
    const { container } = mounted
    expect(container.querySelector('input.tk-field')).toBeNull()
    await click(button(container, t('auto-reload-panel.court-min', { count: 5 })))
    await click(button(container, t('auto-reload-panel.actualiser-toutes-les', { duration: t('auto-reload-panel.court-min', { count: 5 }) })))
    expect(dispatch).toHaveBeenCalledWith({ type: 'tab/auto-reload', id: tabId, seconds: 300, visibleOnly: true })
  })
})

describe('the import', () => {
  const chrome: ImportSourceInfo = { id: 'chrome', name: 'Chrome', blurb: '', categories: ['bookmarks'], profiles: [], found: true, lastUsed: 5 }
  const preview: ImportReport = { ok: true, message: 'phrase', bookmarks: 2140, folders: 3, history: 0, skipped: 2, details: ['why'], notes: ['file missing'], token: 'preview-1' }

  it('proposes the browser found, then shows figures, the reasons behind a link, and takes the import back from a link at the left', async () => {
    const done: ImportReport = { ...preview, details: undefined, token: undefined, undoToken: 'undo-1' }
    installBridge({ importSources: async () => [chrome], importPreview: async () => preview, importCommit: async () => done, closeOverlay: () => undefined })
    mounted = mount(createElement(ImportSheet))
    await settle()
    const { container } = mounted
    expect((container.querySelector('input[type="radio"]') as HTMLInputElement).checked).toBe(true)
    expect(container.querySelector('.import-found')!.textContent).toBe(t('import-sheet.trouve-sur-ce-mac'))
    await click(button(container, t('import-sheet.importer')))
    await settle()
    expect(container.querySelector('.import-outcomes')!.textContent).toContain(countText(2140))
    expect(container.querySelector('.import-report')!.className).toContain('lu-sr')
    expect(container.querySelector('.import-note')!.textContent).toBe('file missing')
    const reasons = () => container.querySelector<HTMLElement>('.import-details')!.hidden
    expect(reasons()).toBe(true)
    await click(container.querySelector('[data-action="aside"]')!)
    expect(reasons()).toBe(false)
    await click(button(container, t('import-sheet.confirmer-l-import')))
    await settle()
    expect(container.querySelector('.lu-foot-start [data-action="undo"]')!.textContent).toBe(t('import-sheet.annuler-l-import'))
  })
})

describe('the work views', () => {
  it('offers to make a new view as the main action', async () => {
    const onNew = vi.fn()
    installBridge({})
    mounted = mount(createElement(WorkViewList, { views: [], spaces: [], onOpen: () => undefined, onMenu: () => undefined, onNew, onClose: () => undefined }))
    await act(async () => undefined)
    await click(button(mounted.container, t('work-view.nouvelle-vue')))
    expect(onNew).toHaveBeenCalled()
  })
})

describe('the empty file library', () => {
  it('shows the three kinds and where each comes from', async () => {
    const state = createInitialState({ now: 1, newId: () => 'x' })
    installBridge({ getSnapshot: async () => ({ state, downloads: [], platform: 'darwin' }) as unknown as UiSnapshot, fileLibrary: async () => ({ ok: true, view: { entries: [], total: 0 } }) })
    mounted = mount(createElement(FileLibrary))
    await settle()
    expect([...mounted.container.querySelectorAll('.filelibrary-cards b')].map((one) => one.textContent)).toEqual([t('sidebar.telechargements'), t('file-library.captures'), t('file-library.exports')])
  })
})

describe('the recent notices', () => {
  it('write the hour without the seconds', () => {
    mounted = mount(createElement(NoticesView, { items: [{ at: NOON + 44_000, message: 'ok' }], onClose: () => undefined }))
    expect(mounted.container.querySelector('time')!.textContent).not.toContain(':00:44')
    expect(mounted.container.querySelector('time')!.textContent!.match(/:/g)).toHaveLength(1)
  })
})
