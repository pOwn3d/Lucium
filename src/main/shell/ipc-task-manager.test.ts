// What the task manager is told of the tabs (`listProcesses` of a window, run for real over a fake Electron): the lock of a space hides its tabs from
// the interface, and the task manager is a window of the interface. A locked space destroys its pages, so every one of its tabs is a « sleeping » tab:
// listed by name, they gave the titles the lock promises to hide to whoever opens Page › Outils › Gestionnaire de tâches. A private tab is not named either.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel, type ProcessRow } from '@shared/ipc'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage } from '@shared/i18n'
import type { RendererHost } from '@shared/processes'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { invokeFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => ({ ...(await import('./ipc-fake.test-support')).fakeElectron(), BrowserWindow: { fromWebContents: () => null } }))

const UI = 1
const LOCKED_TITLE = 'canary-title-behind-the-lock'
const PRIVATE_TITLE = 'canary-title-of-a-private-tab'

/** What the inventory of the renderers was asked: the test reads what it is given, and asks it for the tab of an origin. */
const asked = vi.hoisted(() => ({ tabOnOrigin: null as null | ((origin: string) => string | undefined) }))
vi.mock('./process-meter', () => ({
  processMeter: () => () => [11, 12, 13, 20, 21, 30].map((pid) => ({ pid, type: 'Tab', cpu: 0, memoryKb: pid * 1024 }))
}))
vi.mock('./renderer-hosts', () => ({
  profileReader: () => () => undefined,
  rendererHosts: (input: { group: ReadonlyMap<number, readonly RendererHost[]>; tabOnOrigin: (origin: string) => string | undefined }) => {
    asked.tabOnOrigin = input.tabOnOrigin
    return Promise.resolve(new Map(input.group))
  }
}))

/** What the system says of its memory: no resource panel is open in this file, so nothing else can tell the statement. */
const system = vi.hoisted(() => ({ pressure: 'normal' as 'normal' | 'warning' | 'critical' }))
vi.mock('./sleep-pressure', async (original) => ({
  ...(await original<typeof import('./sleep-pressure')>()),
  memoryPressure: () => Promise.resolve(system.pressure)
}))

/** What the statement of the task manager was given to write, and whether a folder was to be picked. */
const written = vi.hoisted(() => ({ facts: null as null | { addresses: readonly string[]; memoryPressure: boolean }, choose: null as unknown }))
vi.mock('./task-snapshot', async (original) => ({
  ...(await original<typeof import('./task-snapshot')>()),
  TaskSnapshot: class {
    save(_win: unknown, facts: () => { addresses: readonly string[]; memoryPressure: boolean }, choose: boolean): Promise<{ status: 'cancelled' }> {
      written.facts = facts()
      written.choose = choose
      return Promise.resolve({ status: 'cancelled' })
    }
    reveal(): void {}
  }
}))

const { registerIpc } = await import('./ipc')
const { BrowserResources } = await import('./browser-resources')
const { setLockService } = await import('../lock-service')
const { setWindowManager } = await import('./window-manager-holder')

const initial = createInitialState({ now: 0, newId: () => 'x' })
const OPEN = initial.spaces[0]!.id
const tab = (id: string, spaceId: string, title: string, extra: object = {}) => ({ id, spaceId, url: `https://${id}.example/`, title, pinned: false, createdAt: 1, lastActiveAt: 1, ...extra })
const state = {
  ...initial,
  spaces: [{ ...initial.spaces[0]!, name: 'Perso' }, { ...initial.spaces[0]!, id: 'vault', name: 'Coffre' }],
  tabs: [
    tab('open', OPEN, 'Ouvert'),
    tab('asleep', OPEN, 'Endormi'),
    tab('private', OPEN, PRIVATE_TITLE, { private: true }),
    tab('locked-asleep', 'vault', LOCKED_TITLE),
    tab('locked-live', 'vault', LOCKED_TITLE)
  ]
}
/** With windows of their own, the tabs of the other windows: in the state every window shares, not in the view of the first one (`store.get`). */
const otherWindows: (typeof state.tabs)[number][] = []
const root = { get: () => ({ ...state, tabs: [...state.tabs, ...otherWindows] }) }
const store = { get: () => state, subscribe: () => () => {}, root: () => root, dispatch: () => {} } as never

const browser = fakeBrowser({
  store,
  isTabLocked: (t: { spaceId: string }) => lock.spaces.includes(t.spaceId),
  // The real method: which tabs the statement names is what these tests are about.
  openTabAddresses: (): string[] => BrowserResources.prototype.openTabAddresses.call(browser.self as never),
  isWindowLocked: () => false,
  pageProcesses: () => new Map([[11, 'Ouvert'], [12, LOCKED_TITLE], [13, PRIVATE_TITLE]]),
  pageTabs: () => new Map([[11, { tabId: 'open', space: 'Perso' }], [12, { tabId: 'locked-live', space: 'Coffre' }], [13, { tabId: 'private', space: 'Perso' }]]),
  rendererHosts: () =>
    new Map<number, RendererHost[]>([
      [20, [{ kind: 'subframe', tabId: 'locked-live', tabName: LOCKED_TITLE }]],
      [21, [{ kind: 'subframe', tabId: 'private', tabName: PRIVATE_TITLE }]]
    ]),
  sleepingTabs: () => [
    { tabId: 'asleep', name: 'Endormi', space: 'Perso' },
    { tabId: 'locked-asleep', name: LOCKED_TITLE, space: 'Coffre' },
    ...otherWindows.map((other) => ({ tabId: other.id, name: other.title, space: 'Perso' }))
  ]
})

/** The lock as the test sets it: the space « Coffre » locked, or nothing locked. */
const lock = { spaces: [] as string[], app: false }
const lockService = fakeBrowser({
  isAppLocked: () => lock.app,
  lockedSpaces: () => lock.spaces,
  view: () => (lock.spaces.length === 0 ? undefined : { active: true, appLocked: false, lockedSpaces: lock.spaces, guardedSpaces: lock.spaces, touchId: false, retryInMs: 0 })
})
setLockService(lockService.self as never)
registerIpc(browser.self as never, store, {} as never, new Set([UI]))

const rows = async (): Promise<ProcessRow[]> => (await invokeFrom(UI, Channel.listProcesses)) as ProcessRow[]

beforeEach(() => {
  setLanguage('fr')
  lock.spaces = []
  lock.app = false
})

describe('the rows of the task manager and the lock of a space', () => {
  it('names every tab of an open space, asleep or not (the fixture does carry the titles)', async () => {
    const listed = await rows()
    expect(listed.filter((row) => row.name === LOCKED_TITLE).map((row) => row.tabId).sort()).toEqual(['locked-asleep', 'locked-live'])
    expect(listed.find((row) => row.tabId === 'asleep')).toMatchObject({ name: 'Endormi', space: 'Perso', asleep: true })
    expect(asked.tabOnOrigin!('https://locked-asleep.example')).toBe(LOCKED_TITLE)
  })

  it('gives no title, no tab and no row for a sleeping tab of a locked space', async () => {
    lock.spaces = ['vault']
    const listed = await rows()
    expect(JSON.stringify(listed)).not.toContain(LOCKED_TITLE)
    expect(listed.some((row) => row.tabId === 'locked-asleep' || row.tabId === 'locked-live')).toBe(false)
    // A process still alive for a tab of the locked space keeps its row (the memory is real), under a name that says only that.
    expect(listed.find((row) => row.pid === 12)).toMatchObject({ kind: 'tab', name: 'Onglet d’un espace verrouillé' })
    expect(listed.find((row) => row.pid === 12)?.space).toBeUndefined()
    // The rows of the open space are as before.
    expect(listed.find((row) => row.pid === 11)).toMatchObject({ name: 'Ouvert', tabId: 'open', space: 'Perso' })
    expect(listed.find((row) => row.tabId === 'asleep')).toMatchObject({ name: 'Endormi', asleep: true })
  })

  it('does not name the service worker of a site after a tab of a locked space', async () => {
    lock.spaces = ['vault']
    await rows()
    expect(asked.tabOnOrigin!('https://locked-asleep.example')).toBeUndefined()
    expect(asked.tabOnOrigin!('https://open.example')).toBe('Ouvert')
  })

  it('never names a private tab, whose row and actions stay', async () => {
    const listed = await rows()
    expect(JSON.stringify(listed)).not.toContain(PRIVATE_TITLE)
    expect(listed.find((row) => row.pid === 13)).toMatchObject({ kind: 'tab', name: 'Onglet privé', tabId: 'private' })
    expect(listed.find((row) => row.pid === 21)?.name).toBe(frenchSpaces('Sous-cadre de : Onglet privé'))
  })
})

describe('the tabs of another window', () => {
  it('are named, and those a lock or privacy hides stay hidden', async () => {
    lock.spaces = ['vault']
    otherWindows.push(tab('second', OPEN, 'Autre fenêtre'), tab('second-locked', 'vault', LOCKED_TITLE), tab('second-private', OPEN, PRIVATE_TITLE, { private: true }))
    try {
      const listed = await rows()
      expect(listed.find((row) => row.tabId === 'second')).toMatchObject({ name: 'Autre fenêtre', closeAction: 'tab/archive' })
      expect(listed.some((row) => row.tabId === 'second-locked')).toBe(false)
      expect(JSON.stringify(listed)).not.toContain(PRIVATE_TITLE)
      expect(asked.tabOnOrigin!('https://second.example')).toBe('Autre fenêtre')
    } finally {
      otherWindows.length = 0
    }
  })

  it('is put to sleep by the window that holds it', async () => {
    browser.calls.length = 0
    await invokeFrom(UI, Channel.sleepTab, 'second')
    expect(browser.calls.find((call) => call.name === 'sleepTabAnywhere')?.args).toEqual(['second'])
  })

  it('answers whether the tab was put to sleep', async () => {
    for (const done of [true, false]) {
      browser.self['sleepTabAnywhere'] = () => Promise.resolve(done)
      expect(await invokeFrom(UI, Channel.sleepTab, 'second')).toBe(done)
    }
    expect(await invokeFrom(UI, Channel.sleepTab, 12)).toBe(false)
  })
})

describe('the domains of « Enregistrer un relevé »', () => {
  it('are those of the open tabs, without a private tab nor a locked space, and for no other sender', async () => {
    lock.spaces = ['vault']
    await invokeFrom(UI, Channel.taskSnapshot, false)
    expect(written.facts!.addresses).toEqual(['https://open.example/', 'https://asleep.example/'])
    written.facts = null
    expect((await invokeFrom(99, Channel.taskSnapshot, false)) ?? null).toBeNull()
    expect(written.facts).toBeNull()
  })

  it('are those of every window when each has its own tabs, with the same ones left out', async () => {
    lock.spaces = ['vault']
    otherWindows.push(
      tab('second', OPEN, 'Autre fenêtre', { windowKey: 'window-2' }),
      tab('second-private', OPEN, PRIVATE_TITLE, { private: true, windowKey: 'window-2' }),
      tab('second-locked', 'vault', LOCKED_TITLE, { windowKey: 'window-2' })
    )
    try {
      await invokeFrom(UI, Channel.taskSnapshot, false)
      expect(written.facts!.addresses).toEqual(['https://open.example/', 'https://asleep.example/', 'https://second.example/'])
    } finally {
      otherWindows.length = 0
    }
  })

  it('writes nothing while the application is locked', async () => {
    written.facts = null
    lock.app = true
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect((await invokeFrom(UI, Channel.taskSnapshot, false)) ?? null).toBeNull()
    expect(written.facts).toBeNull()
  })
})

describe('what the statement is given', () => {
  it.each([['normal', false], ['warning', true], ['critical', true]] as const)('says the memory pressure with no resource panel open (%s)', async (level, short) => {
    system.pressure = level
    await invokeFrom(UI, Channel.taskSnapshot, false)
    expect(written.facts!.memoryPressure).toBe(short)
    system.pressure = 'normal'
  })

  it('opens the folder dialog for `true` alone, never for another value a message may carry', async () => {
    await invokeFrom(UI, Channel.taskSnapshot, true)
    expect(written.choose).toBe(true)
    for (const forged of ['oui', 1, {}, undefined]) {
      written.choose = null
      await invokeFrom(UI, Channel.taskSnapshot, forged)
      expect(written.choose).toBe(false)
    }
  })
})

describe('the private tabs and the statement', () => {
  it('leaves their domains out with nothing locked, where no lock hides them', async () => {
    await invokeFrom(UI, Channel.taskSnapshot, false)
    expect(written.facts!.addresses).toEqual(['https://open.example/', 'https://asleep.example/', 'https://locked-asleep.example/', 'https://locked-live.example/'])
  })
})

// A private or guest window is a browser of its own, outside the group: its pages were listed as « Page d’une fenêtre privée » and « Terminer la
// tâche » was grey for them, so nothing happened.
describe('the page of a private or guest window', () => {
  const unsent = { value: false }
  const ofPrivate = fakeBrowser({ pageProcesses: () => new Map([[30, PRIVATE_TITLE]]), holdsUnsentInput: (pid: number) => Promise.resolve(pid === 30 && unsent.value) })
  const killed = vi.fn()

  beforeEach(() => {
    unsent.value = false
    killed.mockReset()
    vi.spyOn(process, 'kill').mockImplementation(((pid: number) => (killed(pid), true)) as typeof process.kill)
    setWindowManager({ privateWindows: () => [{ browser: ofPrivate.self }] } as never)
    browser.self['holdsUnsentInput'] = () => Promise.resolve(false)
  })
  afterEach(() => {
    setWindowManager({ privateWindows: () => [] } as never)
    vi.restoreAllMocks()
  })

  it('has the row of a tab, under a name that says nothing of its page', async () => {
    const listed = await rows()
    expect(listed.find((row) => row.pid === 30)).toMatchObject({ kind: 'tab', name: frenchSpaces('Page d’une fenêtre privée') })
    expect(JSON.stringify(listed)).not.toContain(PRIVATE_TITLE)
  })

  it('is ended by « Terminer la tâche »', async () => {
    await invokeFrom(UI, Channel.killProcess, 30)
    expect(killed.mock.calls).toEqual([[30]])
  })

  it('is asked about first when a form of it is being filled', async () => {
    unsent.value = true
    expect(await invokeFrom(UI, Channel.killProcess, 30)).toBe('unsaved')
    expect(killed).not.toHaveBeenCalled()
    await invokeFrom(UI, Channel.killProcess, 30, true)
    expect(killed.mock.calls).toEqual([[30]])
  })

  it('gives no way to end another process', async () => {
    await invokeFrom(UI, Channel.killProcess, 20)
    await invokeFrom(99, Channel.killProcess, 30)
    expect(killed).not.toHaveBeenCalled()
  })
})
