import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { setLanguage, t } from '@shared/i18n'
import { OVERLAY_HOST_ID } from '@shared/translate-image-script'
import { OcrError, type OcrLine } from '../ocr/recognize'
import { ImageTextTranslation, imageFrame, type ImageSource, type ImageTextDeps } from './image-text'

const png = readFileSync(new URL('../../../tests/fixtures/ocr/fr.png', import.meta.url))
const lines: OcrLine[] = [
  { text: 'Montags geschlossen', x: 0, y: 0, width: 1, height: 0.5 },
  { text: 'Geöffnet', x: 0, y: 0.5, width: 1, height: 0.5 }
]

function setup(over: { read?: () => Promise<OcrLine[]>; frame?: ImageSource['frame']; translated?: string } = {}) {
  const scripts: string[] = []
  const asked: Array<[string, string, string]> = []
  const source: ImageSource = {
    frame: over.frame === undefined ? { x: 0, y: 0, width: 1, height: 1 } : over.frame,
    run: async (code) => (scripts.push(code), true),
    picture: async () => png
  }
  const deps: ImageTextDeps = {
    engine: () => async () => (over.read ? over.read() : lines),
    language: () => 'fr',
    target: () => 'fr',
    translate: async (text, from, to) => {
      asked.push([text, from, to])
      return { ok: true, from: 'de', to, text: over.translated ?? 'Fermé le lundi\nOuvert' }
    }
  }
  const session = new ImageTextTranslation(deps)
  session.start(source)
  return { session, scripts, asked }
}

const painted = (scripts: string[]): boolean => scripts.some((code) => code.includes('attachShadow'))
const removed = (scripts: string[]): boolean => scripts.some((code) => code.includes(`${OVERLAY_HOST_ID}")?.remove(); return true`))

beforeEach(() => setLanguage('fr'))
afterEach(() => vi.restoreAllMocks())

describe('the translation of an image or of a zone', () => {
  it('reads the picture, translates its lines and lays them over it; leaving takes them away and forgets the text', async () => {
    const { session, scripts, asked } = setup()
    const view = await session.view()
    expect(view).toMatchObject({ state: 'ready', recognized: 'Montags geschlossen\nGeöffnet', overlaid: true, translation: { ok: true, text: 'Fermé le lundi\nOuvert' } })
    expect(asked).toEqual([['Montags geschlossen\nGeöffnet', 'auto', 'fr']])
    expect(painted(scripts)).toBe(true)
    expect(await session.show(false)).toBe(true)
    session.hide()
    expect(removed(scripts)).toBe(true)
    expect(await session.view()).toBeNull()
    expect(await session.show(true)).toBe(false)
  })

  it('keeps the translation in the panel when the picture has no place, or the lines do not match one for one', async () => {
    for (const over of [{ frame: null }, { translated: 'une seule ligne' }]) {
      const { session, scripts } = setup(over)
      expect(await session.view()).toMatchObject({ state: 'ready', overlaid: false })
      expect(painted(scripts)).toBe(false)
    }
  })

  it('says there is no text, or why it could not be read, and translates nothing then', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const empty = setup({ read: async () => [] })
    expect(await empty.session.view()).toMatchObject({ state: 'empty' })
    const broken = setup({ read: async () => Promise.reject(new OcrError('no-language')) })
    expect(await broken.session.view()).toMatchObject({ state: 'failed', message: expect.stringContaining('langue') })
    expect([...empty.asked, ...broken.asked]).toEqual([])
    expect(await empty.session.translate('de', 'fr')).toMatchObject({ state: 'empty' })
    expect(empty.asked).toEqual([])
  })

  it('says what to install when Tesseract or its language data is missing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const [kind, key] of [['not-installed', 'browser.image-tesseract-absent'], ['no-language-data', 'browser.image-tesseract-sans-langue']] as const) {
      const { session, asked } = setup({ read: async () => Promise.reject(new OcrError(kind)) })
      expect(await session.view(), kind).toMatchObject({ state: 'failed', message: t(key) })
      expect(asked).toEqual([])
    }
  })

  it('takes the lines away when the panel was left while they were being painted', async () => {
    const { session, scripts } = setup()
    session.hide()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(painted(scripts) && !removed(scripts)).toBe(false)
  })

  it('takes where the image is from the page, and nothing from a page that fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await imageFrame(async () => ({ x: 0, y: 0, width: 0.5, height: 0.5 }), { x: 1, y: 2 })).toEqual({ x: 0, y: 0, width: 0.5, height: 0.5 })
    expect(await imageFrame(async () => Promise.reject(new Error('gone')), { x: 1, y: 2 })).toBeNull()
  })
})
