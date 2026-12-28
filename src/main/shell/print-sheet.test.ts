// The controller of the print sheet of a window, run with a stand-in page, preview and window: what opens, what is refused, what is printed.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'
import { defaultPrintSettings, type PrintSheetRequest } from '@shared/print-preview'
import type { Page } from '../engine/types'
import type { PdfPreview } from './pdf-preview'
import { PrintSheet, type PrintSheetDeps, type PrintTarget } from './print-sheet'

const printers = [{ name: 'laser', label: 'Laser' }]
const PDF = new TextEncoder().encode('<</Type /Page>><</Type /Page>>')

function stand(patch: { refused?: boolean; mac?: boolean } = {}) {
  const page = { printers: vi.fn(async () => printers), printToPdf: vi.fn(async (_options: unknown) => PDF), print: vi.fn(), printTo: vi.fn(async (_options: unknown): Promise<string | null> => null) }
  const view = {} as PdfPreview['view']
  const preview = { view, show: vi.fn(async (_pdf: Uint8Array, _options: { grayscale: boolean }) => {}), onEscape: vi.fn((_listener: () => void) => {}), destroy: vi.fn() }
  const target: PrintTarget = { tabId: 't1', url: 'https://example.org/a', title: 'A', private: false, page: page as unknown as Page }
  const state: { target: PrintTarget | null; shown: OverlayRequest | null } = { target, shown: null }
  const sheet: PrintSheet = new PrintSheet({
    target: () => state.target,
    settings: () => ({ pdfBackground: true, pdfMargins: 'normal' }),
    mac: patch.mac ?? false,
    open: (request) => {
      if (!patch.refused) state.shown = request
    },
    shown: () => state.shown,
    close: vi.fn(() => {
      state.shown = null
      sheet.end()
    }),
    createPreview: vi.fn(() => preview as unknown as PdfPreview),
    layer: () => ({ x: 10, y: 20, zoom: 2 }),
    layout: vi.fn(),
    remove: vi.fn(),
    savePdf: vi.fn<PrintSheetDeps['savePdf']>(async () => {}),
    toast: vi.fn()
  })
  const deps = (sheet as unknown as { deps: PrintSheetDeps }).deps
  const request = (): PrintSheetRequest => (state.shown as Extract<OverlayRequest, { panel: 'print' }>).request
  const settings = () => defaultPrintSettings(request())
  return { sheet, deps, page, preview, state, request, settings }
}

afterEach(() => vi.restoreAllMocks())

describe('opening the print sheet', () => {
  it('lists the printers and opens on the page on screen, once', async () => {
    const { sheet, request, page } = stand()
    expect(await sheet.open()).toBe(true)
    expect(request()).toMatchObject({ id: 'print-1', printers, mac: false })
    expect(await sheet.open()).toBe(true)
    expect(page.printers).toHaveBeenCalledTimes(1)
  })

  it('says no where the panel cannot be shown, or with no page', async () => {
    const refused = stand({ refused: true })
    expect(await refused.sheet.open()).toBe(false)
    refused.state.target = null
    expect(await refused.sheet.open()).toBe(false)
  })

  it('opens with no printer, and says so in the log, when the system cannot list them', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { sheet, page, request } = stand()
    page.printers.mockRejectedValueOnce(new Error('no spooler'))
    expect(await sheet.open()).toBe(true)
    expect(request().printers).toEqual([])
    expect(warn).toHaveBeenCalledWith('[print] the printers could not be listed:', expect.any(Error))
  })

  it('opens nothing over another page when the person moved meanwhile', async () => {
    const { sheet, state, page } = stand()
    page.printers.mockImplementationOnce(async () => {
      state.target = null
      return printers
    })
    expect(await sheet.open()).toBe(true)
    expect(state.shown).toBeNull()
  })
})

describe('the preview', () => {
  it('lays the page out, shows it and places it in the window, zoom applied', async () => {
    const { sheet, request, settings, preview } = stand()
    await sheet.open()
    expect(await sheet.preview(request().id, settings())).toEqual({ ok: true, pages: 2 })
    expect(preview.show).toHaveBeenCalledWith(PDF, { grayscale: false })
    expect(sheet.view()).toBeNull()
    sheet.place(request().id, { x: 1, y: 2, width: 100, height: 200 })
    expect(sheet.view()?.bounds).toEqual({ x: 12, y: 24, width: 200, height: 400 })
  })

  it('is grey for a printer in black and white only', async () => {
    const { sheet, request, settings, preview } = stand()
    await sheet.open()
    await sheet.preview(request().id, { ...settings(), color: false })
    expect(preview.show).toHaveBeenLastCalledWith(PDF, { grayscale: true })
    await sheet.preview(request().id, { ...settings(), color: false, destination: '' })
    expect(preview.show).toHaveBeenLastCalledWith(PDF, { grayscale: false })
  })

  it('refuses another id, settings not offered and a range it cannot read', async () => {
    const { sheet, request, settings, page } = stand()
    await sheet.open()
    expect(await sheet.preview('print-9', settings())).toEqual({ ok: false })
    expect(await sheet.preview(request().id, { ...settings(), copies: 0 })).toEqual({ ok: false })
    expect(await sheet.preview(request().id, { ...settings(), pages: 'some', range: 'x' })).toEqual({ ok: false })
    expect(page.printToPdf).not.toHaveBeenCalled()
  })

  it('takes no rectangle that is not one', async () => {
    const { sheet, request, settings } = stand()
    await sheet.open()
    await sheet.preview(request().id, settings())
    for (const rect of [null, 'x', { x: 1, y: 1, width: 0, height: 5 }, { x: -1, y: 1, width: 5, height: 5 }, { x: 1, y: 1, width: Number.NaN, height: 5 }]) {
      sheet.place(request().id, rect)
      expect(sheet.view()).toBeNull()
    }
  })

  it('shows the last one asked, not an older one that ends later', async () => {
    const { sheet, request, settings, page, preview } = stand()
    await sheet.open()
    let release: (pdf: Uint8Array<ArrayBuffer>) => void = () => {}
    page.printToPdf.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
    const older = sheet.preview(request().id, settings())
    const newer = sheet.preview(request().id, { ...settings(), landscape: true })
    expect(await newer).toEqual({ ok: true, pages: 2 })
    release(new Uint8Array())
    expect(await older).toEqual({ ok: false })
    expect(preview.show).toHaveBeenCalledTimes(1)
  })

  it('answers a failure, and logs it, when the page cannot be laid out', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sheet, request, settings, page } = stand()
    await sheet.open()
    page.printToPdf.mockRejectedValueOnce(new Error('gone'))
    expect(await sheet.preview(request().id, settings())).toEqual({ ok: false })
    expect(error).toHaveBeenCalledWith(expect.stringContaining('[print] no preview'), expect.any(Error))
  })

  it('never names the site of a private page in that line, which ends up in the report a person shares', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sheet, request, settings, page, state } = stand()
    state.target!.private = true
    await sheet.open()
    page.printToPdf.mockRejectedValueOnce(new Error('gone'))
    await sheet.preview(request().id, settings())
    expect(error.mock.calls.at(-1)![0]).toContain('(a private page)')
    expect(error.mock.calls.at(-1)![0]).not.toContain('example.org')
  })

  it('goes with the sheet, and Escape in it closes the sheet', async () => {
    const { sheet, request, settings, preview, deps } = stand()
    await sheet.open()
    await sheet.preview(request().id, settings())
    preview.onEscape.mock.calls[0]![0]()
    expect(deps.close).toHaveBeenCalled()
    expect(preview.destroy).toHaveBeenCalled()
    expect(deps.remove).toHaveBeenCalledWith(preview.view)
  })
})

describe('the answer of the sheet', () => {
  it('prints on the printer chosen', async () => {
    const { sheet, request, settings, page, deps } = stand()
    await sheet.open()
    await sheet.act(request().id, 'print', { ...settings(), copies: 2 })
    expect(page.printTo).toHaveBeenCalledWith(expect.objectContaining({ silent: true, deviceName: 'laser', copies: 2 }))
    expect(deps.close).toHaveBeenCalled()
    expect(deps.toast).not.toHaveBeenCalled()
  })

  it('says when the printer refused', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sheet, request, settings, page, deps } = stand()
    await sheet.open()
    page.printTo.mockResolvedValueOnce('offline')
    await sheet.act(request().id, 'print', settings())
    expect(deps.toast).toHaveBeenCalledWith('L’impression a échoué.')
    expect(error).toHaveBeenCalledWith(expect.stringContaining('offline'))
  })

  it('saves a PDF of the chosen settings when that is the destination', async () => {
    const { sheet, request, settings, page, deps } = stand()
    await sheet.open()
    await sheet.act(request().id, 'print', { ...settings(), destination: '', landscape: true })
    expect(page.printTo).not.toHaveBeenCalled()
    await vi.mocked(deps.savePdf).mock.calls[0]![1]()
    expect(page.printToPdf).toHaveBeenCalledWith(expect.objectContaining({ landscape: true }))
  })

  it('hands over to the box of the system', async () => {
    const { sheet, request, page } = stand()
    await sheet.open()
    await sheet.act(request().id, 'system', null)
    expect(page.print).toHaveBeenCalled()
  })

  it('prints nothing on cancel, on another id, on an unknown answer, on settings refused', async () => {
    const { sheet, request, settings, page, deps } = stand({ mac: true })
    await sheet.open()
    await sheet.act('print-9', 'print', settings())
    await sheet.act(request().id, 'burn', settings())
    await sheet.act(request().id, 'print', { ...settings(), destination: 'ghost' })
    await sheet.act(request().id, 'print', { ...settings(), pages: 'some', range: '1, 3' })
    expect(deps.close).not.toHaveBeenCalled()
    await sheet.act(request().id, 'cancel', settings())
    expect(deps.close).toHaveBeenCalled()
    expect(page.printTo).not.toHaveBeenCalled()
  })

  it.each([{ tabId: 't2' }, { url: 'https://example.org/b' }])('prints nothing when the page on screen is no longer the one previewed (%o)', async (moved) => {
    const { sheet, request, settings, page, state, deps } = stand()
    await sheet.open()
    state.target = { ...state.target!, ...moved }
    await sheet.act(request().id, 'print', settings())
    expect(deps.close).toHaveBeenCalled()
    expect(page.printTo).not.toHaveBeenCalled()
  })
})
