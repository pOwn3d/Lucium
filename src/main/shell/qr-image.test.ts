// The picture of the QR sheet: drawn from the address of the sheet the window holds, never from what the interface sends.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'
import { encodeQr, QR_PICTURE_SCALE } from '@shared/qr'

const folder = mkdtempSync(join(tmpdir(), 'lucium-qr-'))
const file = join(folder, 'code.png')
const system = vi.hoisted(() => ({ written: [] as Array<Record<string, Blob>>, asked: [] as unknown[], canceled: false }))
vi.mock('electron', () => ({
  app: { getPath: () => '/downloads' },
  clipboard: { write: async (entries: Array<{ forms: Record<string, Blob> }>) => void system.written.push(...entries.map((entry) => entry.forms)) },
  ClipboardItem: class {
    constructor(readonly forms: Record<string, Blob>) {}
  },
  dialog: { showSaveDialog: async (_win: unknown, options: unknown) => (system.asked.push(options), { canceled: system.canceled, filePath: file }) },
  nativeImage: { createFromBitmap: (_data: Buffer, size: { width: number; height: number }) => ({ size, toPNG: () => Buffer.from(`png ${size.width}`) }) }
}))
const { runQrImage } = await import('./qr-image')

afterAll(() => rmSync(folder, { recursive: true, force: true }))
beforeEach(() => {
  system.written.length = 0
  system.asked.length = 0
  system.canceled = false
  rmSync(file, { force: true })
})

const address = 'https://exemple.fr/chemin?jeton=secret'
const side = (): number => {
  const code = encodeQr(address)
  if ('error' in code) throw new Error(code.error)
  return (code.size + 4) * QR_PICTURE_SCALE
}
const browser = (overlay: OverlayRequest | null) => ({ currentOverlay: () => overlay, showToast: vi.fn() })
const win = {} as never

describe('the picture of the QR sheet', () => {
  it('copies the code of the open sheet, with 2 modules of margin, and says so', async () => {
    const b = browser({ panel: 'qr', text: address })
    await runQrImage(b, win, 'copy')
    expect(system.written).toHaveLength(1)
    expect(await system.written[0]!['image/png']!.text()).toBe(`png ${side()}`)
    expect(b.showToast).toHaveBeenCalledTimes(1)
  })

  it('saves it where the person says, under a name that holds the host and nothing else of the address', async () => {
    await runQrImage(browser({ panel: 'qr', text: address }), win, 'save')
    expect(system.asked).toEqual([expect.objectContaining({ defaultPath: join('/downloads', 'Code QR exemple.fr.png') })])
    expect(readFileSync(file, 'utf8')).toBe(`png ${side()}`)
  })

  it('writes nothing when the person cancels, when no QR sheet is open, or for another word', async () => {
    system.canceled = true
    await runQrImage(browser({ panel: 'qr', text: address }), win, 'save')
    await runQrImage(browser({ panel: 'downloads' }), win, 'copy')
    // Another word opens no box either, whatever the person would have answered.
    system.canceled = false
    system.asked.length = 0
    await runQrImage(browser({ panel: 'qr', text: address }), win, 'https://ailleurs.example')
    expect(system.asked).toEqual([])
    expect(system.written).toEqual([])
    expect(() => readFileSync(file)).toThrow()
  })

  it('says so when the picture cannot be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    rmSync(folder, { recursive: true, force: true })
    const b = browser({ panel: 'qr', text: address })
    await runQrImage(b, win, 'save')
    expect(b.showToast).toHaveBeenCalledWith('L’image du code QR n’a pas pu être copiée ou enregistrée.')
    vi.restoreAllMocks()
  })
})
