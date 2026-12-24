import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { OFFER_ARM_MS } from '@shared/file-offer'
import type { OverlayRequest } from '@shared/ipc'
import { FileOffers, type FileOfferHost } from './file-offer'
import { forgetRecentFiles, rememberCapture } from './recent-files'

const folder = mkdtempSync(join(tmpdir(), 'lucium-offer-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))

const pdf = join(folder, 'report.pdf')
const png = join(folder, 'shot.png')
beforeEach(() => {
  forgetRecentFiles()
  writeFileSync(pdf, 'pdf')
  writeFileSync(png, 'png')
  rememberCapture(pdf, 1)
  rememberCapture(png, 2)
})

type Sheet = Extract<OverlayRequest, { panel: 'fileoffer' }>

function world() {
  const state = { enabled: true, private: false, focused: true, onScreen: true, url: 'https://a.example/form', privateTab: false, overlay: null as OverlayRequest | null, clock: 1000 }
  const page = { openFileField: vi.fn(async () => true), cancelFileField: vi.fn(), giveFiles: vi.fn(async (_paths: string[]) => true) }
  const toast = vi.fn()
  const host: FileOfferHost = {
    enabled: () => state.enabled,
    isPrivate: () => state.private,
    focused: () => state.focused,
    tab: () => ({ url: state.url, private: state.privateTab }),
    onScreen: () => state.onScreen,
    page: () => page,
    downloads: () => [],
    overlay: () => state.overlay,
    openOverlay: (request) => void (state.overlay = request),
    // As the window does: the panel that closes tells the offer.
    closeOverlay: () => {
      state.overlay = null
      offers.dismissed()
    },
    toast
  }
  const offers = new FileOffers(host, () => state.clock)
  const open = (accept = '', multiple = false, fresh = true): boolean => offers.open('t', accept, multiple, fresh)
  const sheet = (): Sheet => state.overlay as Sheet
  const attach = (keys: number[]) => offers.answer({ id: sheet().id, action: 'attach', keys })
  const wait = (): void => void (state.clock += OFFER_ARM_MS)
  return { state, page, toast, offers, open, sheet, attach, wait }
}

describe('opening the sheet', () => {
  it('shows names, never paths, under the host that asks', () => {
    const w = world()
    expect(w.open()).toBe(true)
    expect(w.sheet()).toMatchObject({ panel: 'fileoffer', host: 'a.example', multiple: false, rows: [{ key: 0, name: 'shot.png', source: 'capture', image: true }, { key: 1, name: 'report.pdf', image: false }] })
    expect(JSON.stringify(w.sheet())).not.toContain(folder)
  })

  it('keeps to the files the field accepts', () => {
    const w = world()
    w.open('.pdf')
    expect(w.sheet().rows.map((row) => row.name)).toEqual(['report.pdf'])
  })

  it('leaves the system chooser to open otherwise', () => {
    const refusals: Array<[string, (w: ReturnType<typeof world>) => void, string?, boolean?]> = [
      ['off', (w) => void (w.state.enabled = false)],
      ['private window', (w) => void (w.state.private = true)],
      ['private tab', (w) => void (w.state.privateTab = true)],
      ['window behind', (w) => void (w.state.focused = false)],
      ['tab not on screen', (w) => void (w.state.onScreen = false)],
      ['another panel', (w) => void (w.state.overlay = { panel: 'downloads' })],
      ['no host', (w) => void (w.state.url = 'file:///a.html')],
      ['nothing accepted', () => undefined, '.zip'],
      ['no real input', () => undefined, '', false]
    ]
    for (const [why, change, accept, fresh] of refusals) {
      const w = world()
      change(w)
      expect(w.open(accept, false, fresh), why).toBe(false)
    }
  })

  it('takes a second ask while the sheet is up, and does nothing more', () => {
    const w = world()
    w.open()
    const id = w.sheet().id
    expect(w.open('', false, false)).toBe(true)
    expect(w.sheet().id).toBe(id)
  })
})

describe('the answer of the sheet', () => {
  it('gives the chosen file to the field', () => {
    const w = world()
    w.open()
    w.wait()
    expect(w.attach([1])).toEqual({ ok: true })
    expect(w.page.giveFiles).toHaveBeenCalledWith([pdf])
    expect(w.page.cancelFileField).not.toHaveBeenCalled()
    expect(w.state.overlay).toBeNull()
  })

  it('takes nothing in the first half second', () => {
    const w = world()
    w.open()
    w.state.clock += OFFER_ARM_MS - 1
    expect(w.attach([0])).toEqual({ ok: false, reason: 'early' })
    expect(w.offers.answer({ id: w.sheet().id, action: 'browse' })).toEqual({ ok: false, reason: 'early' })
    expect(w.page.giveFiles).not.toHaveBeenCalled()
    expect(w.page.openFileField).not.toHaveBeenCalled()
  })

  it('takes several files only for a field that takes several', () => {
    const one = world()
    one.open()
    one.wait()
    expect(one.attach([0, 1])).toEqual({ ok: false, reason: 'refused' })
    expect(one.page.giveFiles).not.toHaveBeenCalled()
    const many = world()
    many.open('', true)
    many.wait()
    expect(many.attach([0, 1])).toEqual({ ok: true })
    expect(many.page.giveFiles).toHaveBeenCalledWith([png, pdf])
  })

  it('refuses an answer for another sheet, an unknown row and what is no answer', () => {
    const w = world()
    w.open('.pdf')
    w.wait()
    for (const raw of [{ id: 'other', action: 'attach', keys: [0] }, { id: w.sheet().id, action: 'attach', keys: [1] }, { id: w.sheet().id, action: 'attach', keys: [pdf] }, 'x']) {
      expect(w.offers.answer(raw)).toEqual({ ok: false, reason: 'refused' })
    }
    expect(w.page.giveFiles).not.toHaveBeenCalled()
  })

  it('keeps the sheet and names the row when the file is no longer the one that was offered', () => {
    const w = world()
    w.open()
    w.wait()
    writeFileSync(pdf, 'something else entirely')
    expect(w.attach([1])).toEqual({ ok: false, reason: 'gone', keys: [1] })
    expect(w.page.giveFiles).not.toHaveBeenCalled()
    expect(w.state.overlay).not.toBeNull()
  })

  it('gives nothing once the tab is not the one on screen, the window is behind, or the site changed', () => {
    for (const change of [(w: ReturnType<typeof world>) => void (w.state.onScreen = false), (w: ReturnType<typeof world>) => void (w.state.focused = false), (w: ReturnType<typeof world>) => void (w.state.url = 'https://evil.example/')]) {
      const w = world()
      w.open()
      w.wait()
      change(w)
      expect(w.attach([0])).toEqual({ ok: false, reason: 'refused' })
      expect(w.page.giveFiles).not.toHaveBeenCalled()
      expect(w.toast).toHaveBeenCalled()
    }
  })

  it('opens the system chooser on « another file », and tells the field on a cancel or a closed panel', () => {
    const browse = world()
    browse.open()
    browse.wait()
    browse.offers.answer({ id: browse.sheet().id, action: 'browse' })
    expect(browse.page.openFileField).toHaveBeenCalled()
    expect(browse.page.cancelFileField).not.toHaveBeenCalled()
    const cancel = world()
    cancel.open()
    cancel.offers.answer({ id: cancel.sheet().id, action: 'cancel' })
    expect(cancel.page.cancelFileField).toHaveBeenCalledTimes(1)
    const closed = world()
    closed.open()
    closed.offers.dismissed()
    expect(closed.page.cancelFileField).toHaveBeenCalledTimes(1)
    closed.wait()
    expect(closed.attach([0])).toEqual({ ok: false, reason: 'refused' })
  })

  it('says it when the field does not get its file', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = world()
    w.open()
    w.wait()
    w.page.giveFiles.mockRejectedValueOnce(new Error('detached'))
    w.attach([0])
    await vi.waitFor(() => expect(w.toast).toHaveBeenCalled())
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[file-offer]'), 'detached')
    log.mockRestore()
  })

  it('gives the picture of a picture row of the sheet on screen, and of nothing else', () => {
    const w = world()
    w.open()
    const id = w.sheet().id
    expect(w.offers.picturePath(id, 0)).toBe(png)
    expect(w.offers.picturePath(id, 1)).toBeNull()
    expect(w.offers.picturePath('other', 0)).toBeNull()
    expect(w.offers.picturePath(id, '0')).toBeNull()
  })
})

describe('the field the page holds', () => {
  it('is let go in another tab that asks while the sheet is up', () => {
    const w = world()
    w.open()
    w.offers.open('t', '', false, true)
    expect(w.page.cancelFileField).not.toHaveBeenCalled()
    expect(w.offers.open('other', '', false, true)).toBe(true)
    expect(w.page.cancelFileField).toHaveBeenCalledTimes(1)
  })

  it('is let go when the answer comes too late, or the file could not be put in it', async () => {
    const late = world()
    late.open()
    late.wait()
    late.state.url = 'https://b.example/'
    late.attach([0])
    expect(late.page.cancelFileField).toHaveBeenCalledTimes(1)

    const failed = world()
    failed.page.giveFiles.mockResolvedValueOnce(false)
    failed.open()
    failed.wait()
    failed.attach([0])
    await vi.waitFor(() => expect(failed.page.cancelFileField).toHaveBeenCalledTimes(1))
  })

  it('closes the sheet once its tab leaves the screen or goes to another site, and not before', () => {
    for (const change of [(w: ReturnType<typeof world>) => void (w.state.onScreen = false), (w: ReturnType<typeof world>) => void (w.state.url = 'https://b.example/')]) {
      const w = world()
      w.open()
      w.state.url = 'https://a.example/other'
      w.offers.follow()
      expect(w.state.overlay).not.toBeNull()
      change(w)
      w.offers.follow()
      expect([w.state.overlay, w.page.cancelFileField.mock.calls.length]).toEqual([null, 1])
    }
  })
})

describe('a file moved or deleted since it was noted', () => {
  it('stays in the list, marked gone and with no thumbnail', () => {
    rmSync(png)
    const w = world()
    expect(w.open()).toBe(true)
    expect(w.sheet().rows).toEqual([expect.objectContaining({ name: 'shot.png', gone: true, image: false }), expect.objectContaining({ name: 'report.pdf' })])
    expect(w.sheet().rows[1]!.gone).toBeUndefined()
  })

  it('opens no sheet when nothing left can be chosen', () => {
    rmSync(png)
    rmSync(pdf)
    expect(world().open()).toBe(false)
  })
})
