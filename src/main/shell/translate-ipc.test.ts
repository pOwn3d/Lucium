// The controller of the translation of a window is made by the first thing that asks for it (a menu, the panel, a page that loads in a language always translated),
// and the engine test says where its folders are (`translateEnvironment`) well after that, in a run of many suites. The folders are therefore read when a
// request needs them, not when the controller is made: the run of 10 November 2026 read the real ones for the whole chain, and the pack the test placed
// in its own folder was never found.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import type { TranslateView } from '@shared/translate-local'

const sent = vi.hoisted(() => [] as Array<{ headers?: Record<string, string> }>)

vi.mock('electron', () => ({
  app: { getPath: () => '/real/user-data', getLocale: () => 'fr', getAppPath: () => '/app' },
  BrowserWindow: class {},
  dialog: {},
  net: {
    fetch: (_url: string, init: { headers?: Record<string, string> }) => {
      sent.push(init)
      return Promise.reject(new Error('the network is not part of this test'))
    }
  },
  shell: { openExternal: () => Promise.resolve() }
}))

const { registerTranslateIpc, translateEnvironment } = await import('./translate-ipc')
type Access = Parameters<InstanceType<typeof import('./browser').Browser>['useTranslator']>[0]

const original = { ...translateEnvironment }
const folders: string[] = []
const folder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-translate-ipc-'))
  folders.push(dir)
  return dir
}

afterEach(() => {
  Object.assign(translateEnvironment, original)
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** The window's side of the registration: what it hands the browser to reach its translation. */
function registered(translationNotice: (selection: boolean) => void = () => undefined): Access {
  let access: Access | undefined
  const browser = {
    isPrivate: () => false,
    translatePage: () => null,
    translatePageOf: () => null,
    showTabTranslation: () => undefined,
    translationNotice,
    dispatch: () => undefined,
    useTranslator: (given: Access) => void (access = given)
  }
  const store = { get: () => ({ settings: { ...defaultSettings(), translateLocal: true } }) }
  registerTranslateIpc({ handle: () => undefined } as never, () => true, browser as never, store as never, {} as never)
  return access!
}

describe('the user agent of the downloads', () => {
  // Mozilla's server answers 406 to the browser's own user agent: no model could be installed.
  it('is a neutral one, and the other headers of a request stay', async () => {
    const access = registered()
    const { deps } = access.get()! as unknown as { deps: { fetch: typeof translateEnvironment.fetch } }
    const base = { signal: new AbortController().signal, redirect: 'error', credentials: 'omit', cache: 'no-store' } as const
    await expect(deps.fetch('https://example.invalid/model', base)).rejects.toThrow()
    await expect(deps.fetch('https://example.invalid/model', { ...base, headers: { range: 'bytes=10-' } })).rejects.toThrow()
    expect(sent.map((init) => init.headers)).toEqual([{ 'user-agent': 'model-download' }, { range: 'bytes=10-', 'user-agent': 'model-download' }])
  })
})

describe('the notice of macOS’s translation', () => {
  it('tells the window whether it was a selection that was translated', () => {
    const notices: boolean[] = []
    const deps = (registered((selection) => void notices.push(selection)).get()! as unknown as { deps: { systemNotice(selection: boolean): void } }).deps
    deps.systemNotice(true)
    deps.systemNotice(false)
    expect(notices).toEqual([true, false])
  })
})

describe('the folders of the translation', () => {
  it('are those the engine test names, though the controller was made before it did', async () => {
    const access = registered()
    // Made first, as a menu does, with no folder given: the real ones (userData/translation-models and translation-engine).
    const controller = access.get()!
    const before = await controller.handle({ action: 'refresh' })
    expect((before as TranslateView).folder.path).toBe(join('/real/user-data', 'translation-models'))

    const models = folder()
    const engine = folder()
    translateEnvironment.defaultDir = () => models
    translateEnvironment.engineDir = () => engine
    const after = (await controller.handle({ action: 'refresh' })) as TranslateView
    expect(after.folder).toEqual({ path: models, isDefault: true })
    // The folder of the engine's binary: the controller's own dependency, read at the moment of a request too.
    expect((controller as unknown as { deps: { engineDir: string } }).deps.engineDir).toBe(engine)
  })

  it('are the real ones while nothing names others', () => {
    const controller = registered().get()!
    const deps = (controller as unknown as { deps: { defaultDir: string; engineDir: string } }).deps
    expect([deps.defaultDir, deps.engineDir]).toEqual([join('/real/user-data', 'translation-models'), join('/real/user-data', 'translation-engine')])
  })
})

// Mozilla's records carry filters on the system: a wrong name would offer, or hide, the models of another system.
describe('the system named to the catalogue of models', () => {
  const real = process.platform
  afterEach(() => Object.defineProperty(process, 'platform', { value: real }))

  it.each([
    ['win32', 'WINNT'],
    ['linux', 'Linux']
  ] as const)('on %s is %s', (platform, os) => {
    Object.defineProperty(process, 'platform', { value: platform })
    const controller = registered().get()!
    expect((controller as unknown as { deps: { filterEnv: { os: string } } }).deps.filterEnv.os).toBe(os)
  })
})
