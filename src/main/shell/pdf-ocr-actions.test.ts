import { link, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ write: vi.fn(async () => undefined), box: vi.fn() }))
vi.mock('electron', () => ({ app: {}, clipboard: { writeText: electron.write }, dialog: { showSaveDialog: electron.box } }))

import { t } from '@shared/i18n'
import { createPdfOcr, pdfOcrText, runPdfOcrAction, searchableCopyName, type PdfOcrHost } from './pdf-ocr-actions'

const TEXT = { pages: ['un', 'deux'], unclear: [], language: 'fr' }
// Real absolute paths of the system: `file:///tmp/a.pdf` is no path on Windows, which wants a drive letter.
const ORIGINAL = join(tmpdir(), 'a.pdf')
const COPY = join(tmpdir(), 'b.pdf')

function host(locked = false, url = pathToFileURL(ORIGINAL).href) {
  const ocr = { text: vi.fn(() => TEXT), start: vi.fn(async () => undefined), stop: vi.fn(), dismiss: vi.fn(), copy: vi.fn(async () => Buffer.from('%PDF-')) }
  const toast = vi.fn()
  const browser = {
    snapshot: () => ({ state: { activeSpaceId: 's', activeTabBySpace: { s: 't' }, tabs: [{ id: 't', spaceId: 's', url }] }, runtime: { tabs: {} } }),
    isTabLocked: () => locked,
    scannedPdfs: () => ocr,
    showToast: toast
  } as unknown as PdfOcrHost
  return { browser, ocr, toast }
}

beforeEach(() => vi.clearAllMocks())

describe('the door of the scanned PDFs', () => {
  it('acts for the tab on screen only, and never for a locked one', () => {
    for (const [locked, tab] of [[false, 'other'], [true, 't']] as const) {
      const { browser, ocr } = host(locked)
      runPdfOcrAction(browser, tab, 'copy-all', undefined)
      runPdfOcrAction(browser, tab, 'start', 'fr')
      expect(pdfOcrText(browser, tab)).toBeNull()
      expect(ocr.start).not.toHaveBeenCalled()
    }
    expect(electron.write).not.toHaveBeenCalled()
  })

  it('refuses an unknown action, and takes the interface language for an unknown one', () => {
    const { browser, ocr } = host()
    runPdfOcrAction(browser, 't', 'erase', 1)
    expect(ocr.dismiss).not.toHaveBeenCalled()
    expect(electron.write).not.toHaveBeenCalled()
    runPdfOcrAction(browser, 't', 'start', 'xx')
    expect(ocr.start).toHaveBeenCalledWith('t', expect.stringMatching(/^(fr|en|es)$/))
  })

  it('copies the whole text or one page that exists', () => {
    const { browser } = host()
    runPdfOcrAction(browser, 't', 'copy-all', undefined)
    runPdfOcrAction(browser, 't', 'copy-page', 2)
    for (const page of [0, 3, 'length']) runPdfOcrAction(browser, 't', 'copy-page', page)
    expect(electron.write.mock.calls).toEqual([['un\n\ndeux'], ['deux']])
  })

  it('never writes the copy over the original', async () => {
    const { browser, ocr, toast } = host()
    electron.box.mockResolvedValue({ canceled: false, filePath: ORIGINAL })
    runPdfOcrAction(browser, 't', 'save', undefined)
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(t('pdf-ocr.pas-sur-l-original')))
    expect(ocr.copy).not.toHaveBeenCalled()
  })

  it('never writes it over the original reached by another name', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'pdf-ocr-'))
    try {
      const original = join(folder, 'a.pdf')
      await writeFile(original, '%PDF-')
      if (process.platform !== 'win32') await symlink(original, join(folder, 'soft.pdf'))
      await link(original, join(folder, 'hard.pdf'))
      // A symbolic link to a file needs a privilege on Windows.
      for (const name of process.platform === 'win32' ? ['hard.pdf'] : ['soft.pdf', 'hard.pdf']) {
        const { browser, ocr, toast } = host(false, pathToFileURL(original).href)
        electron.box.mockResolvedValue({ canceled: false, filePath: join(folder, name) })
        runPdfOcrAction(browser, 't', 'save', undefined)
        await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(t('pdf-ocr.pas-sur-l-original')))
        expect(ocr.copy).not.toHaveBeenCalled()
      }
    } finally {
      await rm(folder, { recursive: true })
    }
  })

  it('says it when there is no text left to copy by the time the box is answered', async () => {
    const { browser, ocr, toast } = host()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    electron.box.mockResolvedValue({ canceled: false, filePath: COPY })
    ocr.copy.mockResolvedValue(null as never)
    runPdfOcrAction(browser, 't', 'save', undefined)
    await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(2))
    warn.mockRestore()
  })

  it('says it when the copy cannot be saved', async () => {
    const { browser, ocr, toast } = host()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    electron.box.mockResolvedValue({ canceled: false, filePath: COPY })
    ocr.copy.mockRejectedValue(new Error('boom'))
    runPdfOcrAction(browser, 't', 'save', undefined)
    await vi.waitFor(() => expect(error).toHaveBeenCalled())
    expect(toast).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })

  it('names the copy beside the original, apart from it', () => {
    const name = searchableCopyName(`${pathToFileURL(ORIGINAL).href}#page=2`)
    expect(dirname(name)).toBe(dirname(ORIGINAL))
    expect(basename(name)).toMatch(/^a \(.+\)\.pdf$/)
  })
})

describe('a system that cannot read them', () => {
  it('gets no scanned PDFs at all', () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
    Object.defineProperty(process, 'platform', { value: 'linux' })
    try {
      expect(createPdfOcr(() => undefined)).toBeNull()
    } finally {
      Object.defineProperty(process, 'platform', platform)
    }
  })
})
