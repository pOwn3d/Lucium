// @vitest-environment happy-dom
// The panels and the sidebar, where a click could lose something or a failure said nothing.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ArchivedTab, SidebarState, TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { ARCHIVE_LIMIT } from '@shared/state-clean'
import { ACTION_NOTICE_MS } from '@shared/toast'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, dispatched: [] as unknown[], bridge: {} as Record<string, unknown> }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./api', () => ({
  api: () => ({ dispatch: (action: unknown) => (holder.dispatched.push(action), Promise.resolve()), closeOverlay: () => undefined, ...holder.bridge }),
  useSnapshot: () => holder.snapshot
}))

import { latestHistorySearch } from './ManagePanels'
import { ArchivePanel } from './Panels'
import { ReadLater } from './ReadLater'
import { SidebarUiContext, TabRow, type SidebarUi } from './SidebarRows'
import { TaskManager } from './taskmanager'

let mounted: Mounted | null = null
const state = (change: Partial<SidebarState> = {}): SidebarState => ({ ...createInitialState({ now: 1, newId: () => 'id' }), ...change })
function show(element: ReturnType<typeof createElement>, over: Partial<SidebarState> = {}): HTMLElement {
  holder.snapshot = { state: state(over), runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  mounted = mount(element)
  return mounted.container
}

beforeEach(() => {
  setLanguage('fr')
  holder.dispatched = []
  holder.bridge = {}
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
})

describe('a folder of « Lire plus tard » deleted', () => {
  it('leaves at once, and is only deleted when the notice has had its time', async () => {
    vi.useFakeTimers()
    const folder = { id: 'f1', name: 'Cuisine', collapsed: false }
    const settings = { ...state().settings, useReadLaterFolders: true }
    const container = show(createElement(ReadLater), { settings, readLaterFolders: [folder] as never, readLater: [] })
    await click(container.querySelector('[data-action="delete-folder"]')!)
    expect(container.querySelector('[data-action="delete-folder"]')).toBeNull()
    expect(holder.dispatched).toEqual([])
    expect(container.querySelector('.readlater-undo')?.textContent).toContain('Cuisine')
    act(() => void vi.advanceTimersByTime(ACTION_NOTICE_MS))
    expect(holder.dispatched).toEqual([{ type: 'readlater-folder/delete', id: 'f1' }])
  })
})

describe('the cross of a pinned tab', () => {
  const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: () => undefined, menuRow: () => undefined, dragStartRow: () => undefined, dragStartFolder: () => undefined, dragEnd: () => undefined, clearSelection: () => undefined, hoverStart: () => undefined, hoverEnd: () => undefined }
  const tab = (pinned: boolean) => ({ id: 't1', url: 'https://one.example/', title: 'One', spaceId: 's1', pinned }) as unknown as TabItem
  const press = async (pinned: boolean, detail: number): Promise<number> => {
    holder.dispatched = []
    mounted?.unmount()
    const container = show(createElement(SidebarUiContext.Provider, { value: ui }, createElement(TabRow, { tab: tab(pinned), active: false, inSplit: false, runtime: { tabs: {} } as never })))
    await act(async () => void container.querySelector('.tab-close')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })))
    return holder.dispatched.length
  }

  it('does nothing on the second click of a double click, so that the tab stays pinned', async () => {
    expect(await press(true, 1)).toBe(1)
    expect(await press(true, 2)).toBe(0)
    expect(await press(false, 2)).toBe(1)
  })
})

describe('the archive', () => {
  const entries = (count: number): ArchivedTab[] => Array.from({ length: count }, (_, i) => ({ id: `a${i}`, url: `https://example.fr/${i}`, title: `P${i}`, archivedAt: 1, spaceId: 's' }) as unknown as ArchivedTab)

  it('says it keeps only so many pages, once it is full', () => {
    const said = t('panels.archive-pleine', { count: ARCHIVE_LIMIT })
    expect(show(createElement(ArchivePanel), { archive: entries(ARCHIVE_LIMIT) }).textContent).toContain(said)
    mounted!.unmount()
    expect(show(createElement(ArchivePanel), { archive: entries(2) }).textContent).not.toContain(said)
  })
})

describe('the task manager', () => {
  it('says it is reading the processes before it has them, not after', async () => {
    let answer: (rows: unknown[]) => void = () => undefined
    holder.bridge = { listProcesses: () => new Promise((resolve) => (answer = resolve)) }
    mounted = mount(createElement(TaskManager))
    const container = mounted.container
    expect(container.textContent).toContain(t('taskmanager.lecture'))
    await act(async () => answer([{ pid: 1, kind: 'tab', name: 'Une page', cpu: 1, memoryMb: 1, tabId: 't' }]))
    expect(container.textContent).not.toContain(t('taskmanager.lecture'))
  })
})

describe('a history that cannot be read', () => {
  it('tells the failure of the last request only', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const onFailure = vi.fn()
    const rejects: Array<() => void> = []
    const ask = latestHistorySearch(() => new Promise((_resolve, reject) => rejects.push(() => reject(new Error('no')))), onFailure)
    const first = ask('a')
    const second = ask('b')
    rejects[0]!()
    await first
    expect(onFailure).not.toHaveBeenCalled()
    rejects[1]!()
    await second
    expect(onFailure).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})
