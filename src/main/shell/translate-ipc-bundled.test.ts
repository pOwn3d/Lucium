// The models that come with the application reach the controller of a window: without this wiring the built application would have none.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import type { WorkerLike } from '../translate/bergamot'

vi.mock('electron', () => ({
  app: { getPath: () => '/real/user-data', getLocale: () => 'fr', getAppPath: () => '/app' },
  BrowserWindow: class {},
  dialog: {},
  net: {},
  shell: {}
}))
// Small files in the place of the 79 MB of the real list.
vi.mock('../translate/bundled.json', async () => {
  const { createHash: hash } = await import('node:crypto')
  const file = (name: string, data: string) => ({ name, size: data.length, sha256: hash('sha256').update(data).digest('hex') })
  return {
    default: {
      runtime: { version: '4.0', file: file('bergamot-translator.wasm', 'WASM') },
      packs: [{ from: 'fr', to: 'en', version: '3.0', files: [{ role: 'model', ...file('model.fren.bin', 'MODEL') }, { role: 'vocab', ...file('vocab.fren.spm', 'VOCAB') }] }]
    }
  }
})
vi.mock('../translate/engines', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../translate/engines')>()
  const { createBergamotEngine } = await import('../translate/bergamot')
  const worker = (): WorkerLike => {
    let answer: (reply: unknown) => void = () => undefined
    return {
      on: (event: string, listener: (value: never) => void) => {
        if (event === 'message') answer = listener as (reply: unknown) => void
      },
      postMessage: (message: { id: number; type: string; texts?: string[] }) => {
        queueMicrotask(() => answer(message.type === 'load' ? { id: message.id, type: 'loaded' } : { id: message.id, type: 'translated', texts: message.texts!.map((text) => `en:${text}`) }))
      },
      terminate: async () => 0
    } as unknown as WorkerLike
  }
  return { ...actual, translationEngines: () => new actual.EngineRegistry([createBergamotEngine({ startWorker: worker, glue: async () => '' })]) }
})

const { registerTranslateIpc, translateEnvironment } = await import('./translate-ipc')

const original = { ...translateEnvironment }
const folders: string[] = []
const folder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-translate-ipc-bundled-'))
  folders.push(dir)
  return dir
}

afterEach(() => {
  Object.assign(translateEnvironment, original)
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('the models shipped with the application, in a window', () => {
  it('translate with no request', async () => {
    const shipped = folder()
    for (const [name, data] of [['bergamot/bergamot-translator.wasm', 'WASM'], ['fr-en/model.fren.bin', 'MODEL'], ['fr-en/vocab.fren.spm', 'VOCAB']] as const) {
      mkdirSync(dirname(join(shipped, name)), { recursive: true })
      writeFileSync(join(shipped, name), data)
    }
    const models = folder()
    const engine = folder()
    const fetch = vi.fn(async () => new Response('', { status: 500 }))
    Object.assign(translateEnvironment, { bundledDir: () => shipped, defaultDir: () => models, engineDir: () => engine, systemHelper: () => null, fetch })
    let access: { get(): unknown } | undefined
    const browser = { isPrivate: () => false, translatePage: () => null, translatePageOf: () => null, showTabTranslation: () => undefined, translationNotice: () => undefined, dispatch: () => undefined, useTranslator: (given: { get(): unknown }) => void (access = given) }
    registerTranslateIpc({ handle: () => undefined } as never, () => true, browser as never, { get: () => ({ settings: { ...defaultSettings(), translateLocal: true } }) } as never, {} as never)
    const controller = access!.get() as import('../translate/controller').TranslateController
    await expect(controller.translateText('Bonjour', 'fr', 'en')).resolves.toMatchObject({ ok: true, text: 'en:Bonjour' })
    expect(fetch).not.toHaveBeenCalled()
  })
})
