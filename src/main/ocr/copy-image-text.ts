// « Copy Text from Image »: the image the person right-clicked is taken from the clipboard Chromium copies it to (no new request to the site),
// the clipboard is put back as it was at once, and only a text that was found replaces it.

import { t, type Language, type MessageKey } from '@shared/i18n'
import { OcrError, recognize, type OcrEngine } from './recognize'

/** What this needs of Electron's `clipboard`; `make` builds the entry `write` takes (`new ClipboardItem`). */
export interface OcrClipboard<Item> {
  read(): Promise<ReadonlyArray<{ types: readonly string[]; getType(type: string): Promise<unknown> }>>
  write(items: Item[]): Promise<void>
  make(forms: Record<string, Blob>): Item
  writeText(text: string): Promise<void>
  clear(): void
}

export interface CopyImageTextDeps<Item> {
  /** Chromium's own « Copy Image » at the place of the click. */
  copyImage: () => void
  clipboard: OcrClipboard<Item>
  engine: OcrEngine
  language: Language
  /** Says what became of it; `copied` marks the one message that confirms a copy (it gets a check). */
  say: (message: string, copied?: true) => void
  /** Says that the text is being read, when that takes long enough to be noticed. Only where the message has a place of its own (a header). */
  reading?: () => void
  /** How long the image may take to reach the clipboard. */
  waitMs?: number
}

const PNG = 'image/png'
const POLL_MS = 50
const WAIT_MS = 3000
export const READING_AFTER_MS = 300

async function snapshot<Item>(clipboard: OcrClipboard<Item>): Promise<Array<Record<string, Blob>>> {
  const kept: Array<Record<string, Blob>> = []
  for (const item of await clipboard.read()) {
    const forms: Record<string, Blob> = {}
    for (const type of item.types) {
      const value = await item.getType(type)
      if (value instanceof Blob) forms[type] = value
    }
    if (Object.keys(forms).length > 0) kept.push(forms)
  }
  return kept
}

async function putBack<Item>(clipboard: OcrClipboard<Item>, kept: Array<Record<string, Blob>>): Promise<void> {
  clipboard.clear()
  if (kept.length === 0) return
  try {
    await clipboard.write(kept.map((forms) => clipboard.make(forms)))
  } catch (error) {
    // A form the system gives but does not take back: the text at least is kept.
    console.warn('[ocr] the clipboard could not be put back whole:', error instanceof Error ? error.name : typeof error)
    const text = kept.find((forms) => forms['text/plain'])?.['text/plain']
    if (text) await clipboard.writeText(await text.text())
  }
}

/** The PNG Chromium puts on the (emptied) clipboard: `copyImageAt` says nothing when it is done, so it is waited for. */
async function copiedImage<Item>(clipboard: OcrClipboard<Item>, waitMs: number): Promise<Buffer> {
  for (let waited = 0; waited <= waitMs; waited += POLL_MS) {
    const item = (await clipboard.read()).find((entry) => entry.types.includes(PNG))
    const blob = item ? await item.getType(PNG) : null
    if (blob instanceof Blob && blob.size > 0) return Buffer.from(await blob.arrayBuffer())
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
  throw new OcrError('unavailable')
}

export async function grabImage<Item>({ clipboard, copyImage, waitMs = WAIT_MS }: Pick<CopyImageTextDeps<Item>, 'clipboard' | 'copyImage' | 'waitMs'>): Promise<Buffer> {
  const kept = await snapshot(clipboard)
  try {
    clipboard.clear()
    copyImage()
    return await copiedImage(clipboard, waitMs)
  } finally {
    await putBack(clipboard, kept)
  }
}

export const OCR_FAILURES: Partial<Record<OcrError['kind'], MessageKey>> = { 'too-large': 'browser.image-trop-grande', 'no-language': 'browser.image-sans-langue', 'not-installed': 'browser.image-tesseract-absent', 'no-language-data': 'browser.image-tesseract-sans-langue' }

// One at a time: a second run would take the emptied clipboard of the first one for what to put back.
let running = false

export async function copyImageText<Item>(deps: CopyImageTextDeps<Item>): Promise<void> {
  if (running) return
  running = true
  const slow = deps.reading && setTimeout(deps.reading, READING_AFTER_MS)
  try {
    const text = await recognize(await grabImage(deps), deps.language, deps.engine)
    clearTimeout(slow)
    if (!text) return deps.say(t('browser.image-sans-texte'))
    await deps.clipboard.writeText(text)
    deps.say(t('browser.texte-de-l-image-copie'), true)
  } catch (error) {
    clearTimeout(slow)
    console.warn('[ocr] the text of an image was not copied:', error instanceof Error ? error.message : typeof error)
    deps.say(t((error instanceof OcrError && OCR_FAILURES[error.kind]) || 'browser.texte-de-l-image-echec'))
  } finally {
    running = false
  }
}
