import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t, type MessageKey } from '@shared/i18n'
import { copyImageText, READING_AFTER_MS, type OcrClipboard } from './copy-image-text'
import { OcrError, type OcrEngine } from './recognize'

const png = readFileSync(new URL('../../../tests/fixtures/ocr/en.png', import.meta.url))
type Item = Record<string, Blob>

/** A clipboard in memory: its entries, and the texts written to it. */
function clipboardWith(start: Item[]) {
  const state = { items: start, texts: [] as string[] }
  const clipboard: OcrClipboard<Item> = {
    read: async () => state.items.map((forms) => ({ types: Object.keys(forms), getType: async (type: string) => forms[type] })),
    write: async (items) => void (state.items = items),
    make: (forms) => forms,
    writeText: async (text) => {
      state.texts.push(text)
      state.items = [{ 'text/plain': new Blob([text]) }]
    },
    clear: () => void (state.items = [])
  }
  return { state, clipboard }
}
const before = (): Item[] => [{ 'text/plain': new Blob(['kept']), 'text/html': new Blob(['<b>kept</b>']) }]

async function run(engine: OcrEngine, { start = before(), copies = true } = {}) {
  const { state, clipboard } = clipboardWith(start)
  const said: string[] = []
  await copyImageText({ clipboard, engine, language: 'en', say: (message) => said.push(message), waitMs: 100, copyImage: () => void (copies && (state.items = [{ 'image/png': new Blob([new Uint8Array(png)]) }])) })
  return { state, said }
}

const FAILURES: Array<[string, OcrEngine, MessageKey]> = [
  ['no text in the image', async () => '  ', 'browser.image-sans-texte'],
  ['an engine that fails', async () => Promise.reject(new OcrError('timeout')), 'browser.texte-de-l-image-echec'],
  ['an image too large', async () => Promise.reject(new OcrError('too-large')), 'browser.image-trop-grande'],
  ['no language in the system', async () => Promise.reject(new OcrError('no-language')), 'browser.image-sans-langue'],
  ['no Tesseract on a Linux machine', async () => Promise.reject(new OcrError('not-installed')), 'browser.image-tesseract-absent'],
  ['a Tesseract with no language set', async () => Promise.reject(new OcrError('no-language-data')), 'browser.image-tesseract-sans-langue']
]

describe('copying the text of an image', () => {
  let warn: ReturnType<typeof vi.spyOn>
  beforeEach(() => void (warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)))
  afterEach(() => warn.mockRestore())

  it('reads the image Chromium copied and puts its text alone on the clipboard', async () => {
    const engine = vi.fn(async () => 'The text')
    const { state, said } = await run(engine)
    expect(engine).toHaveBeenCalledWith(png, 'en')
    expect(state.texts).toEqual(['The text'])
    expect(said).toEqual([t('browser.texte-de-l-image-copie')])
  })

  it.each(FAILURES)('with %s, says it and leaves the clipboard as it was', async (_case, engine, key) => {
    const start = before()
    const { state, said } = await run(engine, { start })
    expect(state.items).toEqual(start)
    expect(state.texts).toEqual([])
    expect(said).toEqual([t(key)])
  })

  it('puts the clipboard back when the image never reaches it, and empties again one that was empty', async () => {
    const start = before()
    const { state, said } = await run(async () => 'x', { start, copies: false })
    expect(state.items).toEqual(start)
    expect(said).toEqual([t('browser.texte-de-l-image-echec')])
    expect((await run(async () => '', { start: [] })).state.items).toEqual([])
  })

  it('keeps the text of the clipboard when the system does not take its forms back', async () => {
    const { state, clipboard } = clipboardWith(before())
    clipboard.write = async () => Promise.reject(new Error('unsupported'))
    await copyImageText({ clipboard, engine: async () => '', language: 'en', say: () => undefined, copyImage: () => void (state.items = [{ 'image/png': new Blob([new Uint8Array(png)]) }]) })
    expect(state.texts).toEqual(['kept'])
    expect(warn).toHaveBeenCalled()
  })

  it('says it is reading only when that lasts, and marks the message of a copy alone', async () => {
    for (const [lasts, expected] of [[0, ['copied']], [READING_AFTER_MS + 100, ['reading', 'copied']]] as const) {
      const { state, clipboard } = clipboardWith(before())
      const said: string[] = []
      await copyImageText({
        clipboard,
        engine: () => new Promise<string>((resolve) => setTimeout(() => resolve('text'), lasts)),
        language: 'en',
        reading: () => said.push('reading'),
        say: (_message, copied) => said.push(copied ? 'copied' : 'other'),
        copyImage: () => void (state.items = [{ 'image/png': new Blob([new Uint8Array(png)]) }])
      })
      await new Promise((resolve) => setTimeout(resolve, READING_AFTER_MS + 100))
      expect(said).toEqual(expected)
    }
  })

  it('takes one image at a time', async () => {
    let finish = (_text: string): void => undefined
    const slow = run((): Promise<string> => new Promise<string>((resolve) => { finish = resolve }))
    const second = vi.fn(async (): Promise<string> => 'second')
    expect((await run(second)).said).toEqual([])
    expect(second).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 20))
    finish('first')
    expect((await slow).state.texts).toEqual(['first'])
  })
})
