import { spawn } from 'node:child_process'
import { link, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ write: vi.fn(async () => undefined), box: vi.fn(), downloads: '', menu: vi.fn() }))
vi.mock('electron', () => ({ app: { getPath: () => electron.downloads, getAppPath: () => '/app' }, clipboard: { writeText: electron.write }, dialog: { showSaveDialog: electron.box }, Menu: { buildFromTemplate: (items: unknown) => ({ popup: () => electron.menu(items) }) } }))

import { t } from '@shared/i18n'
import type { SpawnOcr } from '../ocr/engines'
import { createPdfOcr, pdfOcrText, runPdfOcrAction, searchableCopyName, type PdfOcrHost } from './pdf-ocr-actions'

const TEXT = { pages: ['un', 'deux'], unclear: [], language: 'fr' }
// Real absolute paths of the system: `file:///tmp/a.pdf` is no path on Windows, which wants a drive letter.
const ORIGINAL = join(tmpdir(), 'a.pdf')
const COPY = join(tmpdir(), 'b.pdf')

function host(locked = false, url = pathToFileURL(ORIGINAL).href) {
  const ocr = { canCopy: true, text: vi.fn(() => TEXT), start: vi.fn(async () => undefined), stop: vi.fn(), dismiss: vi.fn(), copy: vi.fn(async () => Buffer.from('%PDF-')) }
  const toast = vi.fn()
  const browser = {
    snapshot: () => ({ state: { activeSpaceId: 's', activeTabBySpace: { s: 't' }, tabs: [{ id: 't', spaceId: 's', url }], splits: [] }, runtime: { tabs: {} } }),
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

describe('the scanned PDFs of each system', () => {
  it('exist on the three of them', () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
    try {
      for (const value of ['win32', 'linux']) {
        Object.defineProperty(process, 'platform', { value })
        expect(createPdfOcr(() => undefined, () => undefined), value).not.toBeNull()
      }
    } finally {
      Object.defineProperty(process, 'platform', platform)
    }
  })

  it('reads a PDF of a site from the page of its tab, and checks what it gets', async () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
    Object.defineProperty(process, 'platform', { value: 'win32' })
    // No PowerShell to start on any system: on Windows the real one would be asked about a document that is none.
    vi.stubEnv('SystemRoot', join(tmpdir(), 'no-windows'))
    try {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const answers = [{ kind: 'not-kept' }, { kind: 'bytes', bytes: Buffer.from('<html>') }, { kind: 'bytes', bytes: Buffer.from('%PDF-1.7 /Type /Font') }] as const
      const seen: unknown[] = []
      for (const answer of answers) {
        const states: unknown[] = []
        const cachedPdf = vi.fn(async () => answer)
        const ocr = createPdfOcr((_id, state) => states.push(state), (id) => (id === 't' ? { cachedPdf, showsPdf: async () => true } : undefined))!
        await ocr.look('t', 'https://example.com/a.pdf')
        expect(states).toEqual([{ step: 'offer', pages: 0 }])
        expect(cachedPdf).not.toHaveBeenCalled()
        await ocr.start('t', 'fr')
        expect(cachedPdf).toHaveBeenCalledWith(64 * 1024 * 1024)
        seen.push(states.at(-1))
      }
      expect(seen).toEqual([{ step: 'impossible', pages: 0, reason: 'not-kept' }, { step: 'failed', pages: 0, reason: 'failed' }, { step: 'impossible', pages: 0, reason: 'has-text' }])
    } finally {
      vi.unstubAllEnvs()
      Object.defineProperty(process, 'platform', platform)
    }
  })

  it('reads a PDF under Linux by the Tesseract of the machine, and says what is missing without it', async () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
    Object.defineProperty(process, 'platform', { value: 'linux' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 0xff, 0x80])])
      // Poppler and Tesseract stood in for by this very Node: pdfinfo answers a page, pdftoppm a picture, tesseract its sets then a text.
      let sets = 'fra'
      const answer = (file: string, args: readonly string[]): string => {
        if (file.endsWith('pdfinfo')) return "console.log('Pages: 1')"
        if (file.endsWith('pdftoppm')) return `process.stdout.write(Buffer.from('${png.toString('base64')}','base64'))`
        return args[0] === '--list-langs' ? `console.log('List of available languages:\\n${sets}')` : "console.log('Bonjour')"
      }
      const spawnEngine: SpawnOcr = (file, args, options) => spawn(process.execPath, ['-e', `process.stdin.resume().on('end',()=>{${answer(file, args)}})`], { stdio: options.stdio })
      const page = { showsPdf: async () => true, cachedPdf: async () => ({ kind: 'bytes' as const, bytes: Buffer.from('%PDF-1.7 /Subtype /Image') }) }
      let installed = true
      const tools = { find: (name: string) => `/usr/bin/${name}`, exists: () => installed, spawnEngine }
      const run = async (): Promise<[unknown, unknown]> => {
        const states: unknown[] = []
        const ocr = createPdfOcr((_id, state) => states.push(state), () => page, undefined, tools)!
        await ocr.look('t', 'https://example.com/a.pdf')
        await ocr.start('t', 'fr')
        return [states.at(-1), ocr.text('t')?.pages]
      }
      expect(await run()).toEqual([{ step: 'done', pages: 1, noCopy: true }, ['Bonjour']])
      sets = 'osd'
      expect(await run()).toEqual([{ step: 'failed', pages: 1, reason: 'no-language-data' }, undefined])
      installed = false
      expect(await run()).toEqual([{ step: 'impossible', pages: 0, reason: 'no-engine' }, undefined])
    } finally {
      warn.mockRestore()
      Object.defineProperty(process, 'platform', platform)
    }
  })

  it('proposes for a copy of a PDF of a site a name in the downloads, never a path the address chose', () => {
    electron.downloads = join(tmpdir(), 'downloads')
    for (const [url, name] of [['https://example.com/docs/facture%20mai.pdf?x=1', 'facture mai'], ['https://example.com/a%2F..%2F..%2Fsecret.pdf', 'secret'], ['https://example.com/%E0%A4%A', 'document'], ['https://example.com/a%2F.cache.pdf', 'cache']] as const) {
      const proposed = searchableCopyName(url)
      expect(dirname(proposed), url).toBe(electron.downloads)
      expect(basename(proposed).startsWith(`${name} (`), proposed).toBe(true)
    }
  })

  it('says that no copy is made here instead of opening the box', () => {
    const { browser, ocr, toast } = host()
    Object.assign(ocr, { canCopy: false })
    runPdfOcrAction(browser, 't', 'save', undefined)
    expect(toast).toHaveBeenCalledWith(t('pdf-ocr.copie-absente'))
    expect(electron.box).not.toHaveBeenCalled()
  })
})

describe('the door of a scanned PDF in a split view', () => {
  function split(url = 'https://example.com/a.pdf', step: 'offer' | 'done' = 'offer') {
    const ocr = { canCopy: true, step: vi.fn(() => step), start: vi.fn(async () => undefined), room: vi.fn(), view: vi.fn(), dismiss: vi.fn(), dismissSite: vi.fn(), text: vi.fn(() => TEXT) }
    const tabs = ['t', 'u', 'v'].map((id) => ({ id, spaceId: 's', url }))
    const browser = {
      snapshot: () => ({ state: { activeSpaceId: 's', activeTabBySpace: { s: 't' }, tabs, splits: [{ id: 'x', spaceId: 's', tabIds: ['t', 'u'] }] }, runtime: { tabs: {} } }),
      isTabLocked: () => false,
      scannedPdfs: () => ocr,
      showToast: vi.fn()
    } as unknown as PdfOcrHost
    return { browser, ocr }
  }
  const labels = (): string[] => (electron.menu.mock.calls.at(-1)![0] as { label: string }[]).map((item) => item.label)
  const click = (label: string): void => (electron.menu.mock.calls.at(-1)![0] as { label: string; click(): void }[]).find((item) => item.label === label)!.click()

  it('acts for every pane on screen, and for no other tab', () => {
    const { browser, ocr } = split()
    for (const id of ['u', 'v']) runPdfOcrAction(browser, id, 'start', 'fr')
    expect(ocr.start.mock.calls).toEqual([['u', 'fr']])
    expect(pdfOcrText(browser, 'u')).toBe(TEXT)
  })

  it('passes on the measured height and the view, and nothing else', () => {
    const { browser, ocr } = split()
    runPdfOcrAction(browser, 'u', 'room', 110)
    runPdfOcrAction(browser, 'u', 'room', 'tall')
    runPdfOcrAction(browser, 'u', 'view', 'pdf')
    runPdfOcrAction(browser, 'u', 'view', 'other')
    expect(ocr.room.mock.calls).toEqual([['u', 110]])
    expect(ocr.view.mock.calls).toEqual([['u', 'pdf']])
  })

  it('offers in its menu to stop proposing, for this site or this document', () => {
    const { browser, ocr } = split()
    runPdfOcrAction(browser, 'u', 'menu', undefined)
    expect(labels()).toEqual([t('pdf-ocr.ne-plus-proposer-site'), t('pdf-ocr.ne-plus-proposer')])
    click(t('pdf-ocr.ne-plus-proposer-site'))
    click(t('pdf-ocr.ne-plus-proposer'))
    expect(ocr.dismissSite).toHaveBeenCalledWith('u')
    expect(ocr.dismiss).toHaveBeenCalledWith('u')
  })

  it('has no site entry for a file, and holds the save of a narrow pane once read', () => {
    runPdfOcrAction(split('file:///tmp/a.pdf').browser, 't', 'menu', undefined)
    expect(labels()).toEqual([t('pdf-ocr.ne-plus-proposer')])
    electron.menu.mockClear()
    runPdfOcrAction(split(undefined, 'done').browser, 't', 'menu', 'narrow')
    expect(labels()).toEqual([t('pdf-ocr.enregistrer')])
    electron.menu.mockClear()
    runPdfOcrAction(split(undefined, 'done').browser, 't', 'menu', undefined)
    expect(electron.menu).not.toHaveBeenCalled()
  })
})
