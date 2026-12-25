// The engine side of tab sharing (electron-engine-permissions.ts, `installDisplayMedia`; electron-page-base.ts, `noteTabShare`): the tabs are offered to
// the sheet only, and a tab that was picked is told to the shell, never taken for a screen.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DisplayMediaDeps } from './display-media'

const held = vi.hoisted(() => ({ deps: null as unknown }))

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({ screen: { getAllDisplays: () => [] } })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('./display-media', async (original) => ({ ...(await original<object>()), createDisplayMediaHandler: (deps: unknown) => ((held.deps = deps), () => undefined) }))

const { ElectronEnginePermissions } = await import('./electron-engine-permissions')
const { ElectronPageBase } = await import('./electron-page-base')

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

const TABS = { space: 'Perso', tabs: [{ id: 'notes', title: 'Notes' }] }

function installed(sheet: boolean, answer: string, pages = new Map<string, unknown>()) {
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  vi.stubEnv('XDG_SESSION_TYPE', 'x11')
  const page = {
    window: { isDestroyed: () => true },
    hasSharePicker: sheet,
    shareableTabs: () => TABS,
    askShare: vi.fn(async (_ask: Record<string, unknown>) => ({ id: answer, audio: false })),
    noteTabShare: vi.fn(),
    noteScreenShare: vi.fn(),
    ownWindowShared: vi.fn()
  }
  const engine = { pages, pageOfFrame: () => page, shareExclusions: () => [], chooseShare: async () => answer }
  const install = (ElectronEnginePermissions.prototype as unknown as { installDisplayMedia(this: unknown, ses: unknown): void }).installDisplayMedia
  install.call(engine, { setDisplayMediaRequestHandler: () => undefined })
  const deps = held.deps as Required<DisplayMediaDeps>
  const request = { frame: { url: 'https://meet.example/room' }, audioRequested: false } as never
  return { page, deps, request }
}

describe('the tabs of a share', () => {
  it('are offered to the sheet of Lucium', () => {
    const { deps, request } = installed(true, 'tab:notes')
    expect(deps.context(request)).toMatchObject(TABS)
  })

  it('are not offered to a page without the sheet: its menu lists what the system lists', () => {
    const { deps, request } = installed(false, 'screen:1:0')
    const context = deps.context(request)
    expect(context).not.toHaveProperty('tabs')
    expect(context).not.toHaveProperty('space')
  })

  it('tell the shell which tab was picked, with the site of the call, and are not taken for a screen', async () => {
    const { page, deps, request } = installed(true, 'tab:notes')
    await deps.choose(request, [], { lastId: null } as never)
    expect(page.noteTabShare).toHaveBeenCalledWith('notes', 'meet.example')
    expect(page.noteScreenShare).not.toHaveBeenCalled()
    expect(page.ownWindowShared).not.toHaveBeenCalled()
  })
})

describe('what a picked tab is captured by', () => {
  const pageOf = (mainFrame: object, destroyed: boolean) => ({ webContents: { isDestroyed: () => destroyed, mainFrame } })

  it('is the main frame of the page of that tab, and of no other', () => {
    const notes = { frame: 'notes' }
    const { deps } = installed(true, 'tab:notes', new Map([['meet', pageOf({ frame: 'meet' }, false)], ['notes', pageOf(notes, false)]]))
    expect(deps.tabFrame('notes')).toBe(notes)
  })

  it('is nothing once the page is destroyed, or for a tab that has no page', () => {
    const { deps } = installed(true, 'tab:notes', new Map([['notes', pageOf({ frame: 'notes' }, true)]]))
    expect(deps.tabFrame('notes')).toBeNull()
    expect(deps.tabFrame('asleep')).toBeNull()
  })
})

describe('what the engine hands to the sheet', () => {
  it('names the space of the tabs and says that macOS refuses the screen', async () => {
    const { page, deps, request } = installed(true, 'tab:notes')
    await deps.choose(request, [], { lastId: null, space: 'Perso', screenBlocked: true } as never)
    expect(page.askShare).toHaveBeenCalledWith(expect.objectContaining({ site: 'meet.example', space: 'Perso', screenBlocked: true }))
  })

  it('says neither when there is nothing to say', async () => {
    const { page, deps, request } = installed(true, 'tab:notes')
    await deps.choose(request, [], { lastId: null } as never)
    expect(page.askShare).toHaveBeenCalledTimes(1)
    expect(page.askShare.mock.calls[0]![0]).not.toHaveProperty('space')
    expect(page.askShare.mock.calls[0]![0]).not.toHaveProperty('screenBlocked')
  })
})

describe('a page that was given a tab', () => {
  it('counts as in use of a capture and tells the shell', () => {
    const page = { noteCapture: vi.fn(), events: { tabShared: vi.fn() } }
    ;(ElectronPageBase.prototype as unknown as { noteTabShare(this: unknown, tabId: string, site: string): void }).noteTabShare.call(page, 'notes', 'meet.example')
    expect(page.noteCapture).toHaveBeenCalled()
    expect(page.events.tabShared).toHaveBeenCalledWith('notes', 'meet.example')
  })
})
