import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { applyProtectedVideos, followProtectedVideos, markProtectedVideos, PROTECTED_VIDEOS_OFF_MARK, protectedVideosOff, protectedVideosOfSnapshot, protectedVideosRestartPending } from './protected-videos'

const folder = () => mkdtempSync(join(tmpdir(), 'lucium-videos-'))
/** The data folder of a profile that has already run: it has its state file. */
const profile = () => {
  const dir = folder()
  writeFileSync(join(dir, 'state.json'), '{}')
  return dir
}
const engine = () => {
  const appendSwitch = vi.fn()
  return { app: { commandLine: { appendSwitch } }, appendSwitch }
}

describe('the switch of protected videos', () => {
  it('leaves the component updater alone while nothing was turned off', () => {
    const { app, appendSwitch } = engine()
    expect(applyProtectedVideos({ userDataDir: profile(), app })).toBe(false)
    expect(appendSwitch).not.toHaveBeenCalled()
    expect(protectedVideosOff()).toBe(false)
  })

  it('stops the component updater on a new profile, which nobody has asked yet', () => {
    const { app, appendSwitch } = engine()
    expect(applyProtectedVideos({ userDataDir: folder(), app })).toBe(true)
    expect(appendSwitch).toHaveBeenCalledExactlyOnceWith('disable-component-update')
  })

  it('stops the component updater at the next launch once turned off', () => {
    const dir = folder()
    writeFileSync(join(dir, PROTECTED_VIDEOS_OFF_MARK), '')
    const { app, appendSwitch } = engine()
    expect(applyProtectedVideos({ userDataDir: dir, app })).toBe(true)
    expect(appendSwitch).toHaveBeenCalledExactlyOnceWith('disable-component-update')
    expect(protectedVideosOff()).toBe(true)
    expect(protectedVideosRestartPending({ protectedVideos: false })).toBe(false)
    expect(protectedVideosRestartPending({ protectedVideos: true })).toBe(true)
  })

  it('keeps the mark with the setting', () => {
    const dir = folder()
    let turn: (on: boolean) => void = () => undefined
    followProtectedVideos(dir, { get: () => ({ settings: { protectedVideos: true } }), subscribe: (listener) => (turn = (protectedVideos) => listener({ settings: { protectedVideos } })) }, () => undefined)
    const mark = join(dir, PROTECTED_VIDEOS_OFF_MARK)
    expect(existsSync(mark)).toBe(false)
    turn(false)
    expect(existsSync(mark)).toBe(true)
    turn(true)
    expect(existsSync(mark)).toBe(false)
  })

  it('says in the log that the choice could not be kept', () => {
    const log = vi.fn()
    markProtectedVideos(join(folder(), 'missing', 'deeper'), false, log)
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/protected videos.*could not be kept.*ENOENT/s))
  })

  it('is offered only by a build that has the module, with what waits for a restart', () => {
    applyProtectedVideos({ userDataDir: profile(), app: engine().app })
    expect(protectedVideosOfSnapshot({ protectedVideos: false })).toEqual({})
    applyProtectedVideos({ userDataDir: profile(), app: engine().app, drm: true })
    expect(protectedVideosOfSnapshot({ protectedVideos: true })).toEqual({ protectedVideos: {} })
    expect(protectedVideosOfSnapshot({ protectedVideos: false })).toEqual({ protectedVideos: { restartPending: true } })
  })

  it('is decided before the application is ready, and nothing is asked of the module when off', () => {
    const main = readFileSync(join(__dirname, '..', 'index.ts'), 'utf8')
    expect(main.indexOf('applyProtectedVideos({')).toBeGreaterThan(-1)
    expect(main.indexOf('applyProtectedVideos({')).toBeLessThan(main.indexOf('await app.whenReady()'))
    expect(main).toMatch(/!protectedVideosOff\(\)\) void installWidevine\(/)
    expect(main).toMatch(/followProtectedVideos\(app\.getPath\('userData'\), sharedStore,/)
    expect(readFileSync(join(__dirname, '..', 'shell', 'ipc.ts'), 'utf8')).toMatch(/\|\| protectedVideosRestartPending\(/)
  })
})
