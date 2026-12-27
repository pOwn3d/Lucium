import { EventEmitter } from 'node:events'
import type { App } from 'electron'
import { frenchSpaces } from '@shared/french-typography'
import { setKeyPlatform, setLanguage, t as text } from '@shared/i18n'
import { SOFTWARE_RESTART_SWITCH } from '@shared/rendering'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installSoftwareRendering, RESTART_EXPIRY_MS, SOFTWARE_NOTICE_MS, SoftwareNotice, SoftwareRestart, type NoticeHost, type SoftwareNoticeDeps } from './software-rendering'

const detached = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('./appimage-relaunch', () => ({ relaunchAppImageDetached: detached }))

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!

/** The system and the `APPIMAGE` of the run, whatever machine the test is on. */
function runsOn(system: NodeJS.Platform, appImage = '') {
  Object.defineProperty(process, 'platform', { ...platform, value: system })
  vi.stubEnv('APPIMAGE', appImage)
}

beforeEach(() => {
  runsOn('darwin')
  detached.mockReset().mockImplementation(() => Promise.resolve())
})

afterEach(() => {
  setLanguage('fr')
  Object.defineProperty(process, 'platform', platform)
  vi.unstubAllEnvs()
})

function fakeApp() {
  const app = Object.assign(new EventEmitter(), { quit: vi.fn(), relaunch: vi.fn() })
  return { app, typed: app as unknown as Pick<App, 'on' | 'off' | 'quit' | 'relaunch'> }
}

function restartSetup() {
  const { app, typed } = fakeApp()
  const facts = { system: false, update: false, now: 1000 }
  const log: string[] = []
  const restart = new SoftwareRestart({ app: typed, args: ['https://example.org'], system: () => facts.system, updateWaiting: () => facts.update, log: (line) => log.push(line), now: () => facts.now })
  return { app, facts, log, restart, willQuit: () => app.emit('will-quit') }
}

describe('the restart without extensions asked from Aide › Dépannage', () => {
  it('comes back with --no-extensions, not marked as a graphics restart, once the quit is certain', () => {
    const r = restartSetup()
    expect(r.restart.request({ withoutExtensions: true })).toBe(true)
    expect(r.app.relaunch).not.toHaveBeenCalled()
    r.willQuit()
    expect(r.app.relaunch).toHaveBeenCalledWith({ args: ['--no-extensions'] })
  })

  it('does not restart into an update, and a later plain restart does not keep the switch', () => {
    const r = restartSetup()
    r.facts.update = true
    expect(r.restart.request({ withoutExtensions: true })).toBe(false)
    r.facts.update = false
    expect(r.restart.request()).toBe(true)
    r.willQuit()
    expect(r.app.relaunch).toHaveBeenCalledWith({ args: [SOFTWARE_RESTART_SWITCH] })
  })
})

describe('the restart asked from the notice', () => {
  it('asks to quit on the click and asks to come back only once the quit is certain', () => {
    const r = restartSetup()
    expect(r.restart.request()).toBe(true)
    expect(r.app.quit).toHaveBeenCalledTimes(1)
    expect(r.app.relaunch).not.toHaveBeenCalled()
    r.willQuit()
    expect(r.app.relaunch).toHaveBeenCalledWith({ args: [SOFTWARE_RESTART_SWITCH] })
  })

  it('restarts nothing on a quit nobody asked it for', () => {
    const r = restartSetup()
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
  })

  it('is given up when the quit is cancelled: the next ⌘Q does not bring Lucium back', () => {
    const r = restartSetup()
    r.restart.request()
    r.restart.question('shown')
    r.restart.question('cancelled')
    expect(r.restart.pending()).toBe(false)
    r.restart.question('go')
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
  })

  it('waits as long as the question stays on screen', () => {
    const r = restartSetup()
    r.restart.request()
    r.restart.question('shown')
    r.facts.now += 10 * RESTART_EXPIRY_MS
    r.restart.question('go')
    r.willQuit()
    expect(r.app.relaunch).toHaveBeenCalledTimes(1)
  })

  it('does not follow a quit that comes long after the click', () => {
    const r = restartSetup()
    r.restart.request()
    r.facts.now += RESTART_EXPIRY_MS + 1
    expect(r.restart.pending()).toBe(false)
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
    expect(r.log).toEqual(['[gpu] no restart: this quit did not follow the click'])
  })

  it('is not brought back by the question of a later quit', () => {
    const r = restartSetup()
    r.restart.request()
    r.facts.now += RESTART_EXPIRY_MS + 1
    r.restart.question('shown')
    r.restart.question('go')
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
  })

  it('gives nothing back to a Mac that shuts down', () => {
    const r = restartSetup()
    r.restart.request()
    r.facts.system = true
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
    expect(r.log).toEqual(['[gpu] no restart: the system asked to quit'])
  })

  it('does not even quit while an update waits to be installed', () => {
    const r = restartSetup()
    r.facts.update = true
    expect(r.restart.request()).toBe(false)
    expect(r.app.quit).not.toHaveBeenCalled()
    r.facts.update = false
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
  })

  it('does not start beside an update that was downloaded between the click and the end', () => {
    const r = restartSetup()
    r.restart.request()
    r.facts.update = true
    r.willQuit()
    expect(r.app.relaunch).not.toHaveBeenCalled()
    expect(r.log).toEqual(['[gpu] no restart: an update is being installed'])
  })
})

describe('the restart of an AppImage', () => {
  const file = '/home/ana/Apps/Lucium.AppImage'

  it.each([
    ['without extensions', true, ['--no-extensions']],
    ['from the graphics notice', false, [SOFTWARE_RESTART_SWITCH]]
  ])('%s goes through the detached helper, with the arguments, never app.relaunch', (_name, withoutExtensions, args) => {
    runsOn('linux', file)
    const r = restartSetup()
    r.restart.request({ withoutExtensions })
    expect(detached).not.toHaveBeenCalled()
    r.willQuit()
    expect(detached).toHaveBeenCalledExactlyOnceWith(file, undefined, undefined, undefined, args)
    expect(r.app.relaunch).not.toHaveBeenCalled()
  })

  it.each([
    ['the .deb', 'linux', ''],
    ['Windows, whatever APPIMAGE says', 'win32', file],
    ['a Mac, whatever APPIMAGE says', 'darwin', file]
  ] as const)('is not the way of %s', (_name, system, appImage) => {
    runsOn(system, appImage)
    const r = restartSetup()
    r.restart.request()
    r.willQuit()
    expect(r.app.relaunch).toHaveBeenCalledTimes(1)
    expect(detached).not.toHaveBeenCalled()
  })

  it('says in the log that the helper could not be started', async () => {
    runsOn('linux', file)
    detached.mockImplementation(() => Promise.reject(new Error('spawn /bin/sh ENOENT')))
    const r = restartSetup()
    r.restart.request()
    r.willQuit()
    await vi.waitFor(() => expect(r.log).toEqual(['[gpu] no restart: the AppImage could not be started again: spawn /bin/sh ENOENT']))
  })
})

type Action = Parameters<NoticeHost['showToast']>[1]

function noticeSetup(patch: Partial<SoftwareNoticeDeps> = {}) {
  const showToast = vi.fn<NoticeHost['showToast']>()
  const facts: { muted: boolean; window: NoticeHost | null } = { muted: false, window: { showToast } }
  const focus: Array<() => void> = []
  const unwatch = vi.fn()
  const deps: SoftwareNoticeDeps = {
    muted: () => facts.muted,
    mute: vi.fn(),
    noticeWindow: () => facts.window,
    restoreWindows: () => true,
    restarted: false,
    restart: vi.fn(() => true),
    watchFocus: (listener) => {
      focus.push(listener)
      return unwatch
    },
    ...patch
  }
  const action = (): NonNullable<Action> => showToast.mock.calls[0]![1]!
  return { notice: new SoftwareNotice(deps), deps, facts, focus, unwatch, showToast, action }
}

describe('the notice of software rendering', () => {
  it('shows once in a run, with « Relancer Lucium » and « Ne plus me le dire », and restarts nothing by itself', () => {
    const n = noticeSetup()
    n.notice.offer()
    n.notice.offer()
    expect(n.showToast).toHaveBeenCalledTimes(1)
    expect(n.showToast).toHaveBeenCalledWith(frenchSpaces('Lucium dessine sans la carte graphique : il peut être lent.'), expect.anything(), SOFTWARE_NOTICE_MS, undefined)
    expect(n.action().label).toBe('Relancer Lucium')
    expect(n.action().second!.label).toBe('Ne plus me le dire')
    // « Ne plus me le dire » is the cross of the notice, not a second text button beside « Relancer » (design handoff § 14).
    expect((n.action().second as { cross?: boolean }).cross).toBe(true)
    expect(n.deps.restart).not.toHaveBeenCalled()
    expect(n.deps.mute).not.toHaveBeenCalled()
    n.action().run()
    expect(n.deps.restart).toHaveBeenCalledTimes(1)
    n.action().second!.run()
    expect(n.deps.mute).toHaveBeenCalledTimes(1)
  })

  it('speaks English with the interface', () => {
    setLanguage('en')
    const n = noticeSetup({ restoreWindows: () => false })
    n.notice.offer()
    expect(n.showToast).toHaveBeenCalledWith('Lucium is drawing without the graphics card: it may be slow.', expect.anything(), SOFTWARE_NOTICE_MS, { detail: 'Only the main window will reopen.' })
    expect(n.action().label).toBe('Restart Lucium')
  })

  it('says that only the main window comes back when the windows are not restored', () => {
    const n = noticeSetup({ restoreWindows: () => false })
    n.notice.offer()
    expect(n.showToast.mock.calls[0]![3]).toEqual({ detail: text('rendering.seule-la-fenetre-principale-se-rouvrira') })
  })

  it('says to wait when the restart it asked for did not bring the card back', () => {
    const n = noticeSetup({ restarted: true })
    n.notice.offer()
    expect(n.showToast.mock.calls[0]![0]).toBe(text('rendering.toujours-sans-la-carte-graphique'))
  })

  it('tells why nothing restarted while an update waits', () => {
    const n = noticeSetup({ restart: () => false })
    n.notice.offer()
    n.action().run()
    expect(n.showToast).toHaveBeenLastCalledWith(text('rendering.une-mise-a-jour-est-prete'))
  })

  it('stays silent once muted', () => {
    const n = noticeSetup()
    n.facts.muted = true
    n.notice.offer()
    expect(n.showToast).not.toHaveBeenCalled()
    expect(n.focus).toHaveLength(0)
  })

  it('waits for a window it may show in, watching the focus once, and lets go of it', () => {
    const n = noticeSetup()
    const window = n.facts.window
    n.facts.window = null
    n.notice.offer()
    n.notice.offer()
    expect(n.focus).toHaveLength(1)
    n.facts.window = window
    n.focus[0]!()
    expect(n.showToast).toHaveBeenCalledTimes(1)
    expect(n.unwatch).toHaveBeenCalledTimes(1)
  })
})

describe('the notice tied to the watch', () => {
  function install(argv: string[], muted = false) {
    const { app, typed } = fakeApp()
    const showToast = vi.fn<NoticeHost['showToast']>()
    let found: () => void = () => {}
    let window: NoticeHost | null = { showToast }
    const mute = vi.fn()
    const restart = installSoftwareRendering({ app: typed, argv, watch: { onSoftware: (listener) => void (found = listener) }, settings: () => ({ softwareNoticeMuted: muted, restoreWindows: true }), mute, noticeWindow: () => window, system: () => false, updateWaiting: () => false, log: vi.fn() })
    return { app, showToast, restart, mute, found: () => found(), hide: () => void (window = null), show: () => void (window = { showToast }) }
  }

  it('says nothing until the watch finds software, then restarts through the quit on the click', () => {
    const i = install(['/Applications/Lucium.app', '--user-data-dir=/tmp/p'])
    expect(i.showToast).not.toHaveBeenCalled()
    i.found()
    i.showToast.mock.calls[0]![1]!.run()
    expect(i.app.quit).toHaveBeenCalledTimes(1)
    i.app.emit('will-quit')
    expect(i.app.relaunch).toHaveBeenCalledWith({ args: ['--user-data-dir=/tmp/p', SOFTWARE_RESTART_SWITCH] })
  })

  it('knows it was restarted for this from its command line', () => {
    const i = install(['/Applications/Lucium.app', SOFTWARE_RESTART_SWITCH])
    i.found()
    expect(i.showToast.mock.calls[0]![0]).toBe(text('rendering.toujours-sans-la-carte-graphique'))
  })

  it('shows at the next focus of a window, then stops listening', () => {
    const i = install(['lucium'])
    i.hide()
    i.found()
    i.show()
    i.app.emit('browser-window-focus')
    expect(i.showToast).toHaveBeenCalledTimes(1)
    expect(i.app.listenerCount('browser-window-focus')).toBe(0)
  })

  it('takes `muted` over the setting when the caller gives one: a run asked to draw in software is told nothing', () => {
    const { app, typed } = fakeApp()
    const showToast = vi.fn<NoticeHost['showToast']>()
    let found: () => void = () => {}
    installSoftwareRendering({ app: typed, argv: ['lucium'], watch: { onSoftware: (listener) => void (found = listener) }, settings: () => ({ softwareNoticeMuted: false, restoreWindows: true }), muted: () => true, mute: vi.fn(), noticeWindow: () => ({ showToast }), system: () => false, updateWaiting: () => false, log: vi.fn() })
    found()
    expect(showToast).not.toHaveBeenCalled()
    expect(app.listenerCount('browser-window-focus')).toBe(0)
  })

  it('reads « Ne plus me le dire » from the settings', () => {
    const i = install(['lucium'], true)
    i.found()
    expect(i.showToast).not.toHaveBeenCalled()
  })
})

describe.each(['win32', 'linux'] as const)('the notice on %s', (platform) => {
  afterEach(() => setKeyPlatform(undefined))

  function run() {
    setKeyPlatform(platform)
    const { app, typed } = fakeApp()
    const shown = vi.fn<NoticeHost['showToast']>()
    let tell = () => {}
    const restart = installSoftwareRendering({
      app: typed,
      argv: ['lucium'],
      watch: { onSoftware: (listener) => void (tell = listener) },
      settings: () => ({ softwareNoticeMuted: false, restoreWindows: true }),
      mute: vi.fn(),
      noticeWindow: () => ({ showToast: shown }),
      system: () => false,
      updateWaiting: () => false,
      log: () => {}
    })
    tell()
    tell()
    return { app, shown, restart }
  }

  it('shows once and restarts nothing without the click, even when Lucium quits', () => {
    const r = run()
    expect(r.shown).toHaveBeenCalledTimes(1)
    expect(r.shown.mock.calls[0]![0]).toBe(frenchSpaces('Lucium dessine sans la carte graphique : il peut être lent.'))
    r.app.emit('will-quit')
    expect(r.app.quit).not.toHaveBeenCalled()
    expect(r.app.relaunch).not.toHaveBeenCalled()
  })

  it('restarts after the click once the quit is certain, and not after a cancelled quit', () => {
    const r = run()
    const click = () => r.shown.mock.calls[0]![1]!.run()
    click()
    r.restart.question('shown')
    r.restart.question('cancelled')
    r.app.emit('will-quit')
    expect(r.app.relaunch).not.toHaveBeenCalled()
    click()
    r.app.emit('will-quit')
    expect(r.app.relaunch).toHaveBeenCalledTimes(1)
  })
})
