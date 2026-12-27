// The wiring of the actions of Shortcuts into the links of other applications (external-links-wiring.ts): the real setting, lock, tabs and
// limiter reach them. The addon and Electron are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings, type SidebarState, type TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar-state'
import { AUTOMATION_RATE } from '@shared/automation-url'

const fake = vi.hoisted(() => ({
  written: [] as { name: string; text: string }[],
  released: [] as string[],
  listeners: new Map<string, () => void>(),
  show: vi.fn()
}))

vi.mock('electron', () => ({
  app: { isPackaged: true, focus: vi.fn(), on: (event: string, listener: () => void) => void fake.listeners.set(event, listener) },
  dialog: { showMessageBox: fake.show }
}))
vi.mock('./shortcuts-wiring', async (original) => ({
  ...(await original<typeof import('./shortcuts-wiring')>()),
  loadShortcutsAddon: () => ({
    write: (name: string, text: string) => (fake.written.push({ name, text }), true),
    release: (name: string) => void fake.released.push(name)
  })
}))

import { installExternalLinks, type ExternalLinksDeps } from './external-links-wiring'
import { WaitingLinks } from '@shared/waiting-links'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const request = (rest: string): string => `lucium://shortcut?reply=${ID}&${rest}`

let ids = 0
const base = createInitialState({ newId: () => `id-${++ids}`, now: 0 })
const tab = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: base.spaces[0]!.id, url: `https://${id}.example/`, title: id, pinned: false, createdAt: 0, lastActiveAt: 0, ...extra })

let state: SidebarState
let locked: boolean
const dispatch = vi.fn()

const install = (focusMain = vi.fn()) =>
  installExternalLinks({
    browser: { dispatch, openOverlay: vi.fn(), showToast: vi.fn() },
    store: { get: () => state },
    sharedStore: { get: () => state },
    lock: { isAppLocked: () => locked },
    little: { open: () => '' },
    windowManager: { list: () => [{ id: 'main', win: {} }] },
    focusMain,
    pendingExternalUrls: new WaitingLinks()
  } as unknown as ExternalLinksDeps)

const answer = () => JSON.parse(fake.written.at(-1)!.text) as unknown
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  state = { ...base, settings: { ...defaultSettings(), urlAutomation: true }, tabs: [tab('public'), tab('hidden', { private: true })] }
  locked = false
  fake.written.length = 0
  fake.released.length = 0
  fake.listeners.clear()
  fake.show.mockReset().mockResolvedValue({ response: 1 })
  dispatch.mockReset()
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the actions of Shortcuts among the links of other applications', () => {
  it('are refused while the setting is off', async () => {
    state = { ...state, settings: { ...state.settings, urlAutomation: false } }
    install().openExternalUrl(request('action=tabs'))
    await settle()
    expect(answer()).toEqual({ ok: false, reason: 'disabled' })
    expect(fake.show).not.toHaveBeenCalled()
  })

  it('are refused while Lucium is locked', async () => {
    locked = true
    install().openExternalUrl(request('action=tabs'))
    await settle()
    expect(answer()).toEqual({ ok: false, reason: 'locked' })
  })

  it('give the tabs without the private ones', async () => {
    install().openExternalUrl(request('action=tabs'))
    await settle()
    expect(answer()).toEqual({ ok: true, tabs: [{ title: 'public', url: 'https://public.example/' }] })
  })

  it('select the space of the Focus filter in the main window, which is not brought to the front', async () => {
    const focusMain = vi.fn()
    install(focusMain).openExternalUrl(request(`action=focus&space=${encodeURIComponent(base.spaces[0]!.name)}`))
    await settle()
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'space/select', id: base.spaces[0]!.id })
    expect(focusMain).not.toHaveBeenCalled()
    expect(answer()).toEqual({ ok: true })
  })

  it('share the limit of the commands by address', async () => {
    const links = install()
    for (let i = 0; i < AUTOMATION_RATE.max + 10; i++) {
      links.openExternalUrl('lucium://open?url=https%3A%2F%2Fexample.com%2F')
      links.openExternalUrl(request(`action=open&url=${encodeURIComponent('https://example.com/')}`))
      await settle()
    }
    expect(dispatch).toHaveBeenCalledTimes(AUTOMATION_RATE.max)
  })

  it('leave no answer on a pasteboard when Lucium quits', async () => {
    install().openExternalUrl(request('action=tabs'))
    await settle()
    fake.listeners.get('will-quit')?.()
    expect(fake.released).toEqual([`app.lucium.browser.shortcuts.${ID}`])
  })
})
