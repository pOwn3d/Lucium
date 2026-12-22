// « Copy Text from Image » from the menu's `copyImage` to the text on the clipboard: Electron's `clipboard` is played (its asynchronous
// shape of Electron 45), the engine too. The real clipboard is checked by the engine suite (smoke-capture.ts).

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'

const state = vi.hoisted(() => ({ items: [] as Array<Record<string, Blob>>, read: [] as Buffer[] }))
vi.mock('electron', () => ({
  app: { getAppPath: () => '/src' },
  ClipboardItem: class {
    constructor(readonly forms: Record<string, Blob>) {}
  },
  clipboard: {
    read: async () => state.items.map((forms) => ({ types: Object.keys(forms), getType: async (type: string) => forms[type] })),
    write: async (items: Array<{ forms: Record<string, Blob> }>) => void (state.items = items.map((item) => item.forms)),
    writeText: async (text: string) => void (state.items = [{ 'text/plain': new Blob([text]) }]),
    clear: () => void (state.items = [])
  }
}))
vi.mock('../runtime', () => ({ isBuiltApp: () => false }))
const engine = () => async (png: Buffer) => (state.read.push(png), 'Read text')
vi.mock('../ocr/engines', () => ({ macOcrEngine: engine, windowsOcrEngine: engine, ocrHelperPath: () => '/x' }))
const { copyTextOfImage } = await import('./image-text')

describe('the way from the copied image to its text', () => {
  it('reads the PNG the copy put on the clipboard, and leaves the text there', async () => {
    const png = readFileSync(new URL('../../../tests/fixtures/ocr/en.png', import.meta.url))
    state.items = [{ 'text/plain': new Blob(['before']) }]
    const said = await new Promise<string>((say) => copyTextOfImage(() => void (state.items = [{ 'image/png': new Blob([new Uint8Array(png)]) }]), say))
    expect(said).toBe(t('browser.texte-de-l-image-copie'))
    expect(state.read).toEqual([png])
    expect(await state.items[0]!['text/plain']!.text()).toBe('Read text')
  })
})
