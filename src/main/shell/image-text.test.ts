// « Copy Text from Image » from the menu's `copyImage` to the text on the clipboard: Electron's `clipboard` is played (its asynchronous
// shape of Electron 45), the engine too. The real clipboard is checked by the engine suite (smoke-capture.ts).

import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
const engine = (name: string) => () => async (png: Buffer) => (state.read.push(png), `Read text (${name})`)
const lines = (name: string) => () => name
vi.mock('../ocr/engines', () => ({
  macOcrEngine: engine('darwin'),
  windowsOcrEngine: engine('win32'),
  linuxOcrEngine: engine('linux'),
  macOcrLineEngine: lines('darwin'),
  windowsOcrLineEngine: lines('win32'),
  linuxOcrLineEngine: lines('linux'),
  ocrHelperPath: () => '/x'
}))
const { copyTextOfImage, systemLineEngine } = await import('./image-text')

describe.each(['darwin', 'win32', 'linux'] as const)('the way from the copied image to its text, on %s', (platform) => {
  const real = process.platform
  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: platform })
    state.read = []
  })
  afterEach(() => Object.defineProperty(process, 'platform', { value: real }))

  it('reads the PNG the copy put on the clipboard with the engine of the system, and leaves the text there', async () => {
    const png = readFileSync(new URL('../../../tests/fixtures/ocr/en.png', import.meta.url))
    state.items = [{ 'text/plain': new Blob(['before']) }]
    const said = await new Promise<string>((say) => copyTextOfImage(() => void (state.items = [{ 'image/png': new Blob([new Uint8Array(png)]) }]), say))
    expect(said).toBe(t('browser.texte-de-l-image-copie'))
    expect(state.read).toEqual([png])
    expect(await state.items[0]!['text/plain']!.text()).toBe(`Read text (${platform})`)
  })

  it('reads the lines of a picture with the engine of the system', () => {
    expect(systemLineEngine()).toBe(platform)
  })
})
