import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, symlinkSync } from 'node:fs'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'

const pictures = vi.hoisted(() => ({ dir: '', notices: [] as Array<{ title: string; body: string }> }))
/** What the system's « save as » answers. */
const saveDialog = vi.hoisted(() => vi.fn(async (_window: unknown, _options: { defaultPath: string }) => ({ canceled: true, filePath: '' })))
const clipboardWrite = vi.hoisted(() => vi.fn(async (_items: unknown) => undefined))
vi.mock('electron', () => ({
  app: { getPath: () => pictures.dir },
  clipboard: { write: clipboardWrite },
  ClipboardItem: class {
    constructor(readonly items: unknown) {}
  },
  Notification: class {
    constructor(options: { title: string; body: string }) {
      pictures.notices.push(options)
    }
    on(): void {}
    show(): void {}
  },
  shell: { showItemInFolder: vi.fn() },
  dialog: { showSaveDialog: saveDialog }
}))
vi.mock('./portrait', () => ({ renderPortrait: vi.fn() }))
// The exclusive creation of Windows goes through a link that leads nowhere and makes the file at its target. Played here on demand, so that the
// guard against it is proved on every system.
const windows = vi.hoisted(() => ({ followsLinks: false }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const writeFileSync: typeof fs.writeFileSync = (file, data, options) => {
    const dangling = typeof file === 'string' && fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true && !fs.existsSync(file)
    fs.writeFileSync(windows.followsLinks && dangling ? fs.readlinkSync(file as string) : file, data, options)
  }
  return { ...fs, writeFileSync }
})

import { CaptureShelf } from './capture-shelf'
import { captureActivePage, captureActivePagePortrait, captureSelection, captureSelectionOrTell, deliverCapture, finishAnnotation, saveCapture, saveCaptureAs, takeAnnotatedPage, type AnnotateHost } from './capture'
import { forgetFileLibrary, handleFileLibrary, type FileLibraryEnv } from './file-library'
import { renderPortrait } from './portrait'
import { tempDir } from '../temp-dir'

beforeEach(() => {
  pictures.dir = tempDir('lucium-pictures-')
  pictures.notices.length = 0
  clipboardWrite.mockClear()
  saveDialog.mockReset()
  saveDialog.mockResolvedValue({ canceled: true, filePath: '' })
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-10-24T10:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  windows.followsLinks = false
})

describe('captureActivePage', () => {
  it('saves and copies nothing when the full-page capture gave nothing (cancelled)', async () => {
    const holdCapture = vi.fn(() => null)
    const browser = { followPaneFocus: () => {}, capturingPrivately: () => false, capture: async () => null, holdCapture }
    expect(await captureActivePage(browser as never, true)).toBeNull()
    expect(holdCapture).not.toHaveBeenCalled()
    expect(clipboardWrite).not.toHaveBeenCalled()
    expect(existsSync(join(pictures.dir, 'Lucium'))).toBe(false)
  })
})

describe('saveCapture', () => {
  it('keeps both of two captures of the same kind taken in the same second', async () => {
    const first = await saveCapture(Buffer.from('first'), '-zone')
    const second = await saveCapture(Buffer.from('second'), '-zone')
    const third = await saveCapture(Buffer.from('third'), '-zone')
    expect(new Set([first, second, third]).size).toBe(3)
    expect([first, second, third].map((p) => readFileSync(p, 'utf8'))).toEqual(['first', 'second', 'third'])
    expect(first.endsWith('capture-2026-10-24T10-00-00-zone.png')).toBe(true)
    expect(readdirSync(join(pictures.dir, 'Lucium'))).toHaveLength(3)
  })

  it('never goes through a link that leads nowhere, even where the exclusive creation follows it (Windows)', async () => {
    const folder = join(pictures.dir, 'Lucium')
    const outside = join(pictures.dir, 'outside.png')
    mkdirSync(folder, { recursive: true })
    symlinkSync(outside, join(folder, 'capture-2026-10-24T10-00-00.png'))
    windows.followsLinks = true
    const path = await saveCapture(Buffer.from('x'), '')
    expect(existsSync(outside)).toBe(false)
    expect(path).toBe(join(folder, 'capture-2026-10-24T10-00-00-1.png'))
  })

  it('names captures of another kind, or of another second, by their own stamp', async () => {
    const a = await saveCapture(Buffer.from('a'), '')
    const b = await saveCapture(Buffer.from('b'), '-page-entiere')
    vi.setSystemTime(new Date('2026-10-24T10:00:01Z'))
    const c = await saveCapture(Buffer.from('c'), '')
    expect([a, b, c].map((p) => basename(p))).toEqual(['capture-2026-10-24T10-00-00.png', 'capture-2026-10-24T10-00-00-page-entiere.png', 'capture-2026-10-24T10-00-01.png'])
  })
})

describe('saveCapture options', () => {
  it('copies and says so by default, as every capture always did', async () => {
    const path = await saveCapture(Buffer.from('x'), '')
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(pictures.notices).toEqual([{ title: 'Capture enregistrée', body: `${path}\nCopiée dans le presse-papiers.`, silent: true }])
  })

  it('writes the file only when asked not to copy, and stays silent when asked not to notify', async () => {
    const path = await saveCapture(Buffer.from('x'), '-zone', { copy: false })
    expect(clipboardWrite).not.toHaveBeenCalled()
    expect(pictures.notices[0]?.body).toBe(path)
    pictures.notices.length = 0
    await saveCapture(Buffer.from('y'), '-zone', { copy: false, notify: false })
    expect(pictures.notices).toEqual([])
  })
})

// ---------- the annotation sheet ----------

function pngOf(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  bytes.writeUInt32BE(13, 8)
  bytes.write('IHDR', 12)
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  return bytes
}

/** A browser as the capture flow sees one: the real shelf, a panel that opens unless it is told not to, and the calls written down. */
function browser(enabled = true) {
  const t = {
    enabled,
    panel: null as OverlayRequest | null,
    refuseOverlay: false,
    calls: [] as string[],
    toasts: [] as string[],
    shared: [] as string[]
  }
  const shelf = new CaptureShelf(
    () => t.enabled,
    () => t.panel
  )
  const host: AnnotateHost = {
    holdCapture: (png, suffix, isPrivate, asked) => shelf.hold(png, suffix, isPrivate, asked),
    saveAs: (png, taken, isPrivate) => saveCaptureAs({} as never, png, taken, isPrivate),
    openOverlay: (request) => {
      t.calls.push(`open:${request.panel}`)
      if (!t.refuseOverlay) t.panel = request
    },
    currentOverlay: () => t.panel,
    dropCapture: (id) => {
      t.calls.push('drop')
      shelf.drop(id)
    },
    heldCapture: (id) => shelf.get(id),
    closeOverlay: () => {
      t.calls.push('close')
      t.panel = null
    },
    showToast: (message) => void t.toasts.push(message),
    shareFile: (path) => {
      t.calls.push('share')
      t.shared.push(path)
    },
    openFile: (path) => {
      t.calls.push('open')
      t.shared.push(path)
    },
    dragFile: (path) => {
      t.calls.push('drag')
      t.shared.push(path)
    }
  }
  return { t, host, shelf }
}

const files = () => readdirSync(join(pictures.dir, 'Lucium'))

describe('deliverCapture', () => {
  it('saves and copies at once when the sheet is off, and opens no panel: the direct flow', async () => {
    const b = browser(false)
    const path = await deliverCapture(b.host, pngOf(800, 600), '-zone', false)
    expect(path?.endsWith('-zone.png')).toBe(true)
    expect(files()).toHaveLength(1)
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(b.t.calls).toEqual([])
  })

  it('copies a capture of a private page and writes no file, with the sheet off, too big for it, or with its place taken', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const off = browser(false)
    expect(await deliverCapture(off.host, pngOf(800, 600), '', true)).toBeNull()
    const big = browser()
    expect(await deliverCapture(big.host, pngOf(20_000, 20_000), '', true)).toBeNull()
    const taken = browser()
    taken.t.refuseOverlay = true
    expect(await deliverCapture(taken.host, pngOf(800, 600), '', true)).toBeNull()
    expect(() => files()).toThrow()
    expect(clipboardWrite).toHaveBeenCalledTimes(3)
    warn.mockRestore()
  })

  it('holds the capture and opens the sheet when it is on, and writes nothing yet', async () => {
    const b = browser()
    expect(await deliverCapture(b.host, pngOf(800, 600), '-zone', false)).toBeNull()
    expect(b.t.panel).toMatchObject({ panel: 'annotate', width: 800, height: 600 })
    expect(b.shelf.holding()).toBe(true)
    expect(() => files()).toThrow()
    expect(clipboardWrite).not.toHaveBeenCalled()
  })

  it('saves a picture the sheet cannot take as it always was', async () => {
    const b = browser()
    expect(await deliverCapture(b.host, pngOf(20_000, 20_000), '', false)).not.toBeNull()
    expect(files()).toHaveLength(1)
    expect(b.t.calls).toEqual([])
  })

  it('does not lose the capture when another panel keeps the place: it is saved, the hold is dropped and the log says why', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const b = browser()
    b.t.refuseOverlay = true
    expect(await deliverCapture(b.host, pngOf(800, 600), '', false)).not.toBeNull()
    expect(files()).toHaveLength(1)
    expect(b.shelf.holding()).toBe(false)
    expect(warn.mock.calls.join(' ')).toContain('could not open')
  })
})

describe('finishAnnotation', () => {
  /** The sheet is open on a capture; `png` is what it sends back. */
  async function opened(action: unknown = 'save', png: Uint8Array = pngOf(800, 600)) {
    const b = browser()
    await deliverCapture(b.host, pngOf(800, 600), '-zone', false)
    const id = (b.t.panel as { id: string }).id
    b.t.calls.length = 0
    return { ...b, request: { id, action, png } }
  }

  it('saves the picture drawn on where the person says, proposing the title of the capture as its name, and closes the sheet', async () => {
    const o = await opened('save')
    const chosen = join(pictures.dir, 'choisi.png')
    saveDialog.mockResolvedValue({ canceled: false, filePath: chosen })
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(readFileSync(chosen)).toEqual(pngOf(800, 600))
    const proposed = saveDialog.mock.calls[0]![1].defaultPath
    expect(basename(proposed)).toMatch(/^Capture du 24 oct\. à \d\d\.00\.png$/)
    expect(proposed.startsWith(join(pictures.dir, 'Lucium'))).toBe(true)
    expect(clipboardWrite).not.toHaveBeenCalled()
    expect(await listed()).toEqual(['choisi.png'])
    expect(o.t.calls).toEqual(['drop', 'close'])
    expect(o.shelf.holding()).toBe(false)
  })

  it('keeps the sheet and writes nothing when the dialog is closed without saving', async () => {
    const o = await opened('save')
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(files()).toEqual([])
    expect(o.t.calls).toEqual([])
    expect(o.shelf.holding()).toBe(true)
  })

  it('opens the library on the captures, with the picture saved in it', async () => {
    const o = await opened('library')
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(files()).toHaveLength(1)
    expect(o.t.calls).toEqual(['drop', 'close', 'open:filelibrary'])
    expect(o.t.panel).toEqual({ panel: 'filelibrary', kind: 'capture' })
  })

  it('drags out the saved picture, with the sheet gone first so that the page under it can take the drop', async () => {
    const o = await opened('drag')
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(files()).toEqual(['capture-2026-10-24T10-00-00-zone-annote.png'])
    expect(o.t.shared).toEqual([join(pictures.dir, 'Lucium', 'capture-2026-10-24T10-00-00-zone-annote.png')])
    expect(o.t.calls).toEqual(['drop', 'close', 'drag'])
    expect(clipboardWrite).not.toHaveBeenCalled()
  })

  it('takes the next name over a file or a link already there, and writes through neither', async () => {
    const folder = join(pictures.dir, 'Lucium')
    const outside = join(pictures.dir, 'outside.png')
    mkdirSync(folder, { recursive: true })
    // A link that leads nowhere reads as « no such file »: written through, it would make the file outside the folder.
    symlinkSync(outside, join(folder, 'capture-2026-10-24T10-00-00-zone-annote.png'))
    writeFileSync(join(folder, 'capture-2026-10-24T10-00-00-zone-annote-1.png'), 'kept')
    const o = await opened('drag')
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(existsSync(outside)).toBe(false)
    expect(readFileSync(join(folder, 'capture-2026-10-24T10-00-00-zone-annote-1.png'), 'utf8')).toBe('kept')
    expect(o.t.shared).toEqual([join(folder, 'capture-2026-10-24T10-00-00-zone-annote-2.png')])
  })

  it('drags nothing for an id that is not the held one: the interface names a capture, never a file', async () => {
    const o = await opened('drag')
    expect((await finishAnnotation(o.host, { ...o.request, id: '/etc/passwd' })).ok).toBe(false)
    expect(o.t.shared).toEqual([])
    expect(() => files()).toThrow()
  })

  it('copies, keeps the copy in the library, says so in the window and closes the sheet', async () => {
    const o = await opened('copy')
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(files()).toEqual(['capture-2026-10-24T10-00-00-zone-annote.png'])
    expect(await listed()).toEqual(['capture-2026-10-24T10-00-00-zone-annote.png'])
    expect(o.t.toasts).toEqual(['Capture copiée dans le presse-papiers'])
    expect(o.t.calls).toEqual(['drop', 'close'])
  })

  it('shares from a saved file: the sheet goes first, then the menu opens on the file', async () => {
    const o = await opened('share')
    expect(await finishAnnotation(o.host, o.request)).toEqual({ ok: true })
    expect(o.t.calls).toEqual(['drop', 'close', 'share'])
    expect(o.t.shared).toHaveLength(1)
    expect(o.t.shared[0]).toBe(join(pictures.dir, 'Lucium', 'capture-2026-10-24T10-00-00-zone-annote.png'))
    expect(readFileSync(o.t.shared[0]!)).toEqual(pngOf(800, 600))
    expect(pictures.notices).toEqual([])
    expect(clipboardWrite).not.toHaveBeenCalled()
  })

  it('answers that the capture is gone when no sheet is open for it, and does nothing', async () => {
    const o = await opened()
    for (const id of ['11111111-1111-1111-1111-111111111111', undefined, 7]) {
      expect(await finishAnnotation(o.host, { ...o.request, id }), String(id)).toEqual({ ok: false, message: 'Cette capture n’est plus disponible.' })
    }
    expect(await finishAnnotation(o.host, null)).toMatchObject({ ok: false })
    o.t.panel = null
    expect(await finishAnnotation(o.host, o.request)).toMatchObject({ ok: false })
    expect(() => files()).toThrow()
    expect(o.t.calls).toEqual([])
  })

  it('refuses a request that is not the sheet’s: an unknown action, a picture of another size or that is not a PNG; writes nothing and logs it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const o = await opened()
    const refused = { ok: false, message: 'L’image envoyée par la feuille n’est pas valide.' }
    expect(await finishAnnotation(o.host, { ...o.request, action: 'delete' })).toEqual(refused)
    expect(await finishAnnotation(o.host, { ...o.request, png: pngOf(10, 10) })).toEqual(refused)
    expect(await finishAnnotation(o.host, { ...o.request, png: Buffer.from('<html>not a picture, but long enough to have a header</html>') })).toEqual(refused)
    expect(() => files()).toThrow()
    expect(clipboardWrite).not.toHaveBeenCalled()
    expect(o.t.calls).toEqual([])
    expect(o.shelf.holding()).toBe(true)
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual(['[capture] the annotation sheet sent a request that was refused (action)', '[capture] the annotation sheet sent a request that was refused (picture)', '[capture] the annotation sheet sent a request that was refused (picture)'])
  })

  it('keeps the sheet and the capture when saving fails, tells the user why and logs the cause', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const o = await opened('save')
    // A file where the folder of the captures should be: the folder cannot be made.
    writeFileSync(join(pictures.dir, 'Lucium'), 'in the way')
    const reply = await finishAnnotation(o.host, o.request)
    expect(reply.ok).toBe(false)
    expect(!reply.ok && reply.message).toMatch(/^La capture n’a pas pu être enregistrée\./)
    expect(error.mock.calls[0]?.[0]).toBe('[capture] annotated capture: save failed:')
    expect(o.t.calls).toEqual([])
    expect(o.shelf.holding()).toBe(true)
  })

  it('keeps the sheet when the clipboard refuses, and does not say it copied', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const o = await opened('copy')
    clipboardWrite.mockRejectedValueOnce(new Error('clipboard busy'))
    const reply = await finishAnnotation(o.host, o.request)
    expect(reply).toEqual({ ok: false, message: 'La capture n’a pas pu être copiée. clipboard busy' })
    expect(o.t.toasts).toEqual([])
    expect(o.t.calls).toEqual([])
    expect(error).toHaveBeenCalledTimes(1)
  })
})

describe('captureSelectionOrTell', () => {
  const RECT = { x: 10, y: 10, width: 100, height: 80 }
  /** A browser that holds nothing and takes the capture `region` gives (or fails with `error`). */
  const browserOf = (region: () => Promise<Buffer | null>) => ({ captureRegion: region, holdCapture: () => null, capturingPrivately: () => false }) as unknown as Parameters<typeof captureSelectionOrTell>[0]

  it('saves the picture and says nothing when it works', async () => {
    const toast = vi.fn()
    await captureSelectionOrTell(browserOf(async () => Buffer.from('png')), RECT, toast)
    expect(readdirSync(join(pictures.dir, 'Lucium'))).toHaveLength(1)
    expect(toast).not.toHaveBeenCalled()
  })

  it('tells the user, with a toast, when the capture fails: the selection layer is gone and nothing else would say that no picture was made', async () => {
    const toast = vi.fn()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await captureSelectionOrTell(
      browserOf(async () => {
        throw new Error('the page is gone')
      }),
      RECT,
      toast
    )
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast.mock.calls[0]![0]).toContain('capture')
    expect(error).toHaveBeenCalledWith('[capture] region capture failed:', expect.any(Error))
  })

  it('tells the user too when the picture cannot be written (a full disk)', async () => {
    const toast = vi.fn()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    // A file where the parent of the folder should be: it cannot be made (ENOTDIR), on every system (a path under /dev/null would be a plain folder on Windows).
    const blocker = join(pictures.dir, 'blocker')
    writeFileSync(blocker, 'a file')
    pictures.dir = join(blocker, 'not-a-folder')
    await captureSelectionOrTell(browserOf(async () => Buffer.from('png')), RECT, toast)
    expect(toast).toHaveBeenCalledTimes(1)
  })
})

// ---------- what was private when the picture was taken ----------

/** The captures the file library lists. */
async function listed(): Promise<string[]> {
  const env = { isPrivate: false, downloads: [], capturesFolder: join(pictures.dir, 'Lucium') } as unknown as FileLibraryEnv
  return (await handleFileLibrary({ action: 'list' }, env)).view.entries.map((entry) => entry.name)
}

describe('a capture taken on a private tab', () => {
  beforeEach(() => forgetFileLibrary())

  /** A browser whose private tab is left while the picture is being made: by the time it is there, an ordinary tab is on screen. */
  function leaving(sheet: boolean) {
    const made = browser(sheet)
    let onPrivate = true
    const picture = async () => {
      onPrivate = false
      return pngOf(800, 600)
    }
    const whole = Object.assign(made.host, { followPaneFocus: () => undefined, capturingPrivately: () => onPrivate, capture: picture, captureRegion: picture, siteColor: async () => '#000' })
    return { ...made, browser: whole as unknown as Parameters<typeof captureActivePage>[0] }
  }

  const ways: Array<[string, (b: Parameters<typeof captureActivePage>[0]) => Promise<unknown>]> = [
    ['the page', (b) => captureActivePage(b, true)],
    ['a region', (b) => captureSelection(b, { x: 10, y: 10, width: 100, height: 80 })],
    ['the portrait', (b) => captureActivePagePortrait(b)]
  ]

  it.each(ways)('is never written nor listed, though an ordinary tab is on screen when %s is ready', async (_name, take) => {
    vi.mocked(renderPortrait).mockResolvedValue(pngOf(800, 600))
    await take(leaving(false).browser)
    expect(() => files()).toThrow()
    expect(await listed()).toEqual([])
  })

  it('writes nothing when a private capture is copied from the sheet, and offers no library for it', async () => {
    const b = leaving(true)
    await captureActivePage(b.browser, false)
    expect(b.t.panel).toMatchObject({ private: true })
    const id = (b.t.panel as { id: string }).id
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect((await finishAnnotation(b.host, { id, action: 'library', png: pngOf(800, 600) })).ok).toBe(false)
    expect(await finishAnnotation(b.host, { id, action: 'copy', png: pngOf(800, 600) })).toEqual({ ok: true })
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(() => files()).toThrow()
  })

  it.each(['save', 'open', 'drag', 'share'])('stays private through the sheet: %s after the tab was left', async (action) => {
    const b = leaving(true)
    await captureActivePage(b.browser, false)
    const id = (b.t.panel as { id: string }).id
    saveDialog.mockResolvedValue({ canceled: false, filePath: join(pictures.dir, 'Lucium', 'choisi.png') })
    expect(await finishAnnotation(b.host, { id, action, png: pngOf(800, 600) })).toEqual({ ok: true })
    expect(files()).toHaveLength(1)
    expect(await listed()).toEqual([])
  })

  it('stays private when another panel keeps the place of the sheet: nothing is written', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const b = leaving(true)
    b.t.refuseOverlay = true
    await captureActivePage(b.browser, false)
    expect(() => files()).toThrow()
    expect(await listed()).toEqual([])
  })
})

describe('the buttons under a chosen zone (board B01)', () => {
  const RECT = { x: 10, y: 10, width: 100, height: 80 }
  function zone(onPrivate: boolean, sheet = false) {
    const made = browser(sheet)
    const whole = Object.assign(made.host, { capturingPrivately: () => onPrivate, captureRegion: async () => pngOf(800, 600) })
    return { ...made, browser: whole as unknown as Parameters<typeof captureSelection>[0] }
  }
  beforeEach(() => forgetFileLibrary())

  it('« Copier » saves and copies, and the capture is in the library', async () => {
    const z = zone(false, true)
    await captureSelection(z.browser, RECT, 'copy')
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(await listed()).toEqual(['capture-2026-10-24T10-00-00-zone.png'])
    expect(z.t.calls).toEqual([])
  })

  it('« Copier » writes nothing from a private window, and says it copied', async () => {
    const z = zone(true)
    await captureSelection(z.browser, RECT, 'copy')
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(() => files()).toThrow()
    expect(z.t.toasts).toEqual(['Capture copiée dans le presse-papiers'])
  })

  it('« Annoter » opens the sheet, even with « Annoter les captures » off', async () => {
    const z = zone(false, false)
    await captureSelection(z.browser, RECT, 'annotate')
    expect(z.t.panel).toMatchObject({ panel: 'annotate' })
    expect(() => files()).toThrow()
    expect(clipboardWrite).not.toHaveBeenCalled()
  })

  it('lists a capture saved under the proposed name in the folder, at the next launch too', async () => {
    const z = zone(false)
    saveDialog.mockImplementation(async (_window, options) => ({ canceled: false, filePath: options.defaultPath }))
    await captureSelection(z.browser, RECT, 'save', {} as never)
    forgetFileLibrary()
    expect(await listed()).toEqual(files())
    expect(files()).toHaveLength(1)
  })

  it('« Enregistrer… » asks where, and writes there only', async () => {
    const z = zone(false)
    const chosen = join(pictures.dir, 'zone.png')
    saveDialog.mockResolvedValue({ canceled: false, filePath: chosen })
    await captureSelection(z.browser, RECT, 'save', {} as never)
    expect(existsSync(chosen)).toBe(true)
    expect(clipboardWrite).not.toHaveBeenCalled()
    expect(files()).toEqual([])
  })
})

describe('takeAnnotatedPage', () => {
  const page = (b: ReturnType<typeof browser>) => ({ ...b.host, capture: async () => pngOf(800, 600), capturingPrivately: () => false })

  // Guard: the sheet opens on the held picture, marked as an annotated page, even with the annotation sheet of captures off; nothing is written.
  it('opens the sheet of the annotated page, only when called, and writes nothing', async () => {
    const b = browser(false)
    const open = await takeAnnotatedPage(page(b))
    expect(b.t.panel).toBeNull()
    open()
    expect(b.t.panel).toMatchObject({ panel: 'annotate', drawn: true, width: 800, height: 600 })
    expect(() => files()).toThrow()
  })

  // Guard: « les dessins ne sont pas gardés » : copying that picture writes no file.
  it('copies the picture without keeping a file of it', async () => {
    const b = browser()
    ;(await takeAnnotatedPage(page(b)))()
    const id = (b.t.panel as { id: string }).id
    expect(await finishAnnotation(b.host, { id, action: 'copy', png: pngOf(800, 600) })).toEqual({ ok: true })
    expect(clipboardWrite).toHaveBeenCalledTimes(1)
    expect(() => files()).toThrow()
  })

  it('tells the person when another panel keeps the place', async () => {
    const b = browser()
    b.t.refuseOverlay = true
    ;(await takeAnnotatedPage(page(b)))()
    expect(b.t.toasts).toHaveLength(1)
    expect(b.shelf.holding()).toBe(false)
  })

  it('rejects when there is no picture', async () => {
    const b = browser()
    await expect(takeAnnotatedPage({ ...page(b), capture: async () => null })).rejects.toThrow()
  })
})
