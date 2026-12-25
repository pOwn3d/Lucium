import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings, type SidebarState, type TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar-state'
import { FeatureGates } from './feature-gate'
import { SpotlightClicks, SPOTLIGHT_ACTIVITY, SPOTLIGHT_IDENTIFIER_KEY } from './spotlight'
import { installSpotlight, SPOTLIGHT_ADDON, type SpotlightWiring } from './spotlight-wiring'

const app = vi.hoisted(() => ({ isPackaged: true, userData: '', handlers: new Map<string, (event: { preventDefault(): void }) => void>(), exit: vi.fn() }))
vi.mock('electron', () => ({
  app: {
    get isPackaged() {
      return app.isPackaged
    },
    getPath: () => app.userData,
    on: (name: string, handler: (event: { preventDefault(): void }) => void) => app.handlers.set(name, handler),
    exit: app.exit
  }
}))

const base = createInitialState({ newId: () => 'space-1', now: 0 })
const tab = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 'space-1', url: `https://${id}.example/`, title: id, pinned: false, createdAt: 0, lastActiveAt: 0, ...extra })

const index = new Set<string>()
const addon = {
  available: () => true,
  put: async (_domain: string, json: string) => void (JSON.parse(json) as Array<{ id: string }>).forEach((item) => index.add(item.id)),
  remove: async (json: string) => void (JSON.parse(json) as string[]).forEach((id) => index.delete(id)),
  clear: async () => index.clear()
}

let state: SidebarState
let listeners: Set<() => void>
let removed: (profileId: string, change: { kind: string; all?: boolean }) => void
let appLocked: boolean
let dlopen: ReturnType<typeof vi.spyOn>
const platform = process.platform
const resources = process.resourcesPath
const main = { dispatch: vi.fn(), showToast: vi.fn() }
const second = { dispatch: vi.fn() }
const focusMain = vi.fn()
const focusWindow = vi.fn()
const pages = vi.fn(() => [{ url: 'https://seen.example/', title: 'seen', visitCount: 1, lastVisitAt: 1 }])

const install = (extra: Partial<SpotlightWiring> = {}) => {
  const clicks = new SpotlightClicks()
  const store = { get: () => state, subscribe: (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener)) }
  const open = installSpotlight({
    gates: new FeatureGates(store as unknown as SpotlightWiring['store']),
    store: store as unknown as SpotlightWiring['store'],
    history: { profiles: () => ['default'], of: () => ({ indexable: pages }), watch: (watcher: typeof removed) => (removed = watcher) } as unknown as SpotlightWiring['history'],
    lock: { isAppLocked: () => appLocked, subscribe: () => () => {} } as unknown as SpotlightWiring['lock'],
    browser: main as unknown as SpotlightWiring['browser'],
    windows: { list: () => [{ id: 'main', browser: main }, { id: 'window-2', browser: second }], focusWindow } as unknown as SpotlightWiring['windows'],
    focusMain,
    clicks,
    allowed: true,
    ...extra
  })
  open()
  return (identifier: string) => clicks.heard(SPOTLIGHT_ACTIVITY, { [SPOTLIGHT_IDENTIFIER_KEY]: identifier })
}
const flush = () => new Promise((resolve) => setImmediate(resolve))

beforeEach(() => {
  app.userData = mkdtempSync(join(tmpdir(), 'lucium-spotlight-wiring-'))
  app.handlers.clear()
  app.exit.mockReset()
  writeFileSync(join(app.userData, SPOTLIGHT_ADDON), '')
  Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true })
  Object.defineProperty(process, 'resourcesPath', { value: app.userData, configurable: true })
  dlopen = vi.spyOn(process, 'dlopen').mockImplementation((module) => void ((module as { exports: unknown }).exports = addon))
  state = { ...base, settings: { ...defaultSettings(), spotlightIndex: true }, tabs: [tab('a'), tab('b')] }
  listeners = new Set()
  index.clear()
  appLocked = false
  for (const spy of [main.dispatch, main.showToast, second.dispatch, focusMain, focusWindow, pages]) spy.mockClear()
})
afterEach(() => {
  dlopen.mockRestore()
  vi.restoreAllMocks()
  Object.defineProperty(process, 'platform', { value: platform, configurable: true })
  Object.defineProperty(process, 'resourcesPath', { value: resources, configurable: true })
  rmSync(app.userData, { recursive: true, force: true })
})

describe('Spotlight as main() puts it in place', () => {
  it('loads nothing in a test run or in the demonstration', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    install({ allowed: false })
    await flush()
    expect(dlopen).not.toHaveBeenCalled()
    expect(index.size).toBe(0)
  })

  it('opens the tab that was clicked, in the main window', async () => {
    const click = install()
    await flush()
    click('tab:a')
    expect(main.dispatch.mock.calls).toEqual([[{ type: 'tab/select', id: 'a' }]])
    expect(focusMain).toHaveBeenCalled()
  })

  it('ignores a click while the application is locked', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const click = install()
    await flush()
    appLocked = true
    click('tab:a')
    expect(main.dispatch).not.toHaveBeenCalled()
  })

  it('opens a tab of another window with tabs of its own in that window', async () => {
    state = { ...state, settings: { ...state.settings, independentWindows: true }, tabs: [tab('a', { windowKey: 'window-2' })] }
    const click = install()
    await flush()
    click('tab:a')
    expect(second.dispatch.mock.calls).toEqual([[{ type: 'tab/select', id: 'a' }]])
    expect(focusWindow).toHaveBeenCalledWith('window-2')
    expect(main.dispatch).not.toHaveBeenCalled()
    expect(focusMain).not.toHaveBeenCalled()
  })

  it('takes erased pages out at once', async () => {
    state = { ...state, settings: { ...state.settings, spotlightHistory: true } }
    install()
    await flush()
    expect([...index].some((id) => id.startsWith('history:'))).toBe(true)
    pages.mockReturnValueOnce([])
    removed('default', { kind: 'removed' })
    await flush()
    expect([...index]).toEqual(['tab:a', 'tab:b'])
  })

  it('holds the quit until what waits is written, then ends', async () => {
    install()
    await flush()
    state = { ...state, tabs: [tab('a'), tab('b'), tab('c')] }
    for (const listener of listeners) listener()
    const event = { preventDefault: vi.fn() }
    app.handlers.get('will-quit')!(event)
    expect(event.preventDefault).toHaveBeenCalled()
    await flush()
    expect(index.has('tab:c')).toBe(true)
    expect(app.exit).toHaveBeenCalledWith(0)
  })

  it('does not hold a quit that has nothing left to write', async () => {
    install()
    await flush()
    const event = { preventDefault: vi.fn() }
    app.handlers.get('will-quit')!(event)
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(app.exit).not.toHaveBeenCalled()
  })
})
