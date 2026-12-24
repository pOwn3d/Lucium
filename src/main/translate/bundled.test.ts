import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings, type Settings } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { createBergamotEngine, type WorkerLike } from './bergamot'
import LIST from './bundled.json'
import { BundledTranslation, bundledFolder, type BundledList } from './bundled'
import { TranslateController } from './controller'
import { EngineRegistry, glossaryEngine } from './engines'

const sha = (data: string): string => createHash('sha256').update(data).digest('hex')
const dirs: string[] = []
const tmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-bundled-'))
  dirs.push(dir)
  return dir
}
beforeEach(() => setLanguage('fr'))
afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const file = (name: string, data: string) => ({ name, size: data.length, sha256: sha(data) })
const list: BundledList = {
  runtime: { version: '4.0', file: file('bergamot-translator.wasm', 'WASM') },
  packs: [{ from: 'fr', to: 'en', version: '3.0', files: [{ role: 'model', ...file('model.fren.bin', 'MODEL') }, { role: 'vocab', ...file('vocab.fren.spm', 'VOCAB') }] }]
}

/** The resources folder of a build: what `list` names, as it names it. */
function shipped(over: Record<string, string> = {}): string {
  const root = tmp()
  const files = { 'bergamot/bergamot-translator.wasm': 'WASM', 'fr-en/model.fren.bin': 'MODEL', 'fr-en/vocab.fren.spm': 'VOCAB', ...over }
  for (const [name, data] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), data)
  }
  return root
}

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

/** A new installation: an empty models folder, no downloaded engine, and a network that fails the test if it is used. */
function installation(root: string, modelsDir = tmp()) {
  const fetch = vi.fn(async () => new Response('', { status: 500 }))
  const settings: Settings = { ...defaultSettings(), translateLocal: true }
  const controller = new TranslateController({
    settings: () => settings,
    page: () => null,
    readOnly: false,
    defaultDir: modelsDir,
    engineDir: tmp(),
    engines: new EngineRegistry([createBergamotEngine({ startWorker: worker, glue: async () => '' }), glossaryEngine]),
    bundled: new BundledTranslation(root, list),
    fetch,
    chooseFolder: async () => null,
    saveFolder: () => undefined,
    systemLocale: () => 'fr-FR'
  })
  return { controller, fetch, modelsDir }
}

describe('the models shipped with the application', () => {
  it('translate on a new installation, with no request', async () => {
    const { controller, fetch } = installation(shipped())
    await expect(controller.translateText('Bonjour', 'fr', 'en')).resolves.toMatchObject({ ok: true, text: 'en:Bonjour' })
    const view = await controller.view(false)
    expect(view.packs).toEqual([expect.objectContaining({ from: 'fr', to: 'en', bundled: true, verified: true })])
    expect(view.ready).toContain('bergamot')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    ['a model', { 'fr-en/model.fren.bin': 'MODEl' }],
    ['the engine', { 'bergamot/bergamot-translator.wasm': 'WASm' }]
  ])('refuse %s changed by one byte, say so, and offer the download again', async (_what, over) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { controller } = installation(shipped(over))
    const answer = await controller.translateText('Bonjour', 'fr', 'en')
    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining('livré avec Lucium') })
    // Set aside: the pair is missing again, so the panel and « Installer » look for it.
    await expect(controller.translateText('Bonjour', 'fr', 'en')).resolves.toMatchObject({ ok: false, missing: [['fr', 'en']] })
  })

  it('leave the pair the person has to the person, and write nothing in their folder', async () => {
    const modelsDir = tmp()
    mkdirSync(join(modelsDir, 'fr-en'))
    writeFileSync(join(modelsDir, 'fr-en', 'model.fren.bin'), 'MINE')
    writeFileSync(join(modelsDir, 'fr-en', 'vocab.fren.spm'), 'MINE2')
    const manifest = { schema: 1, engine: 'bergamot', from: 'fr', to: 'en', version: '9', files: [{ role: 'model', ...file('model.fren.bin', 'MINE') }, { role: 'vocab', ...file('vocab.fren.spm', 'MINE2') }] }
    writeFileSync(join(modelsDir, 'fr-en', 'manifest.json'), JSON.stringify(manifest))
    const { controller } = installation(shipped(), modelsDir)
    expect((await controller.view(false)).packs).toEqual([expect.objectContaining({ version: '9' })])
  })

  it('are looked for in the resources of a built application, where the package puts them, and nowhere from the sources', () => {
    expect(bundledFolder({ built: true, resourcesPath: '/A/Resources' })?.replaceAll('\\', '/')).toBe('/A/Resources/translation')
    expect(bundledFolder({ built: false, resourcesPath: '/A/Resources' })).toBeNull()
  })

  it('are nothing in a build that carries none', async () => {
    const { controller } = installation(tmp())
    const view = await controller.view(false)
    expect(view.packs).toEqual([])
    expect(view.ready).not.toContain('bergamot')
  })

  it('are French and English both ways, pinned by size and fingerprint, from Mozilla', () => {
    expect(LIST.packs.map((pack) => `${pack.from}-${pack.to}`)).toEqual(['fr-en', 'en-fr'])
    for (const entry of [LIST.runtime.file, ...LIST.packs.flatMap((pack) => pack.files)]) {
      expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(new URL(entry.url).origin).toBe('https://firefox-settings-attachments.cdn.mozilla.net')
    }
  })
})
