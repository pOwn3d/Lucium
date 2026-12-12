// A download dragged out of Lucium: the interface names it by its id, and the main process decides what file that is and whether it may leave.
// Real files and a real link on disk; the window, its popover and the system's drag are recorded (no window).
import { mkdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { DownloadInfo } from '@shared/model'
import { tempDir } from '../temp-dir'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { draggableDownload } from './drag-out'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const ui = vi.hoisted(() => ({ dragIcon: vi.fn(), startDrag: vi.fn() }))
vi.mock('./download-ui', () => ({ downloadUi: () => ui }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let dir = ''
const at = (name: string) => join(dir, name)
const row = (id: string, name: string, state: DownloadInfo['state'] = 'completed'): DownloadInfo => ({ id, filename: name, path: at(name), url: `https://x.example/${name}`, state, receivedBytes: 1, totalBytes: 1, startedAt: 0 })

beforeEach(() => {
  dir = tempDir('lucium-drag-')
  writeFileSync(at('a.pdf'), 'a')
  writeFileSync(at('secret'), 'not to leave')
  symlinkSync(at('secret'), at('link.pdf'))
  mkdirSync(at('folder.pdf'))
})

const ICON = { the: 'icon' }
beforeEach(() => {
  ui.dragIcon.mockReset().mockResolvedValue(ICON)
  ui.startDrag.mockReset()
})

const rows = (): DownloadInfo[] => [row('dl-1', 'a.pdf'), row('dl-2', 'a.pdf', 'progressing'), row('dl-3', 'a.pdf', 'interrupted'), row('dl-4', 'a.pdf', 'cancelled'), row('dl-5', 'gone.pdf'), row('dl-6', 'link.pdf'), row('dl-7', 'folder.pdf')]

describe('draggableDownload', () => {
  it('gives the finished file of the list', () => {
    expect(draggableDownload(rows(), 'dl-1')).toMatchObject({ ok: true, download: { path: at('a.pdf') } })
  })

  it.each([
    ['an unknown id', 'dl-99', 'unknown'],
    ['a path sent in place of an id', at('secret'), 'unknown'],
    ['something that is not a string', { id: 'dl-1' }, 'unknown'],
    ['a download still coming', 'dl-2', 'unfinished'],
    ['an interrupted one', 'dl-3', 'unfinished'],
    ['a cancelled one', 'dl-4', 'unfinished'],
    ['a file that is gone', 'dl-5', 'missing'],
    ['a link put at the place of the file', 'dl-6', 'not-a-file'],
    ['a folder', 'dl-7', 'not-a-file']
  ])('refuses %s', (_name, id, why) => {
    expect(draggableDownload(rows(), id)).toMatchObject({ ok: false, why })
  })
})

/** A window with its popover of downloads open, and what it is asked to do, in order. */
function windowOf(downloads: DownloadInfo[], isPrivate = false) {
  const calls: string[] = []
  const state = { panel: 'downloads' as string | null }
  const webContents = { the: 'interface of the window' }
  const { self } = fakeBrowser({ leader: { downloads }, win: { webContents, isDestroyed: () => false }, isPrivate: () => isPrivate })
  const toast = vi.fn()
  Object.assign(self as object, {
    showToast: toast,
    // The two steps of the method under test, as the class has them.
    judgeDrag: shell['judgeDrag'],
    startFileDrag: shell['startFileDrag'],
    currentPanel: () => state.panel,
    closeOverlay: () => {
      calls.push('close')
      state.panel = null
    }
  })
  ui.startDrag.mockImplementation(() => calls.push('drag'))
  return { calls, state, toast, webContents, drag: (id: unknown) => shell['dragDownload']!.call(self, id) as Promise<void> }
}

describe('dragDownload', () => {
  it('closes the popover, then starts the drag of that file from the interface of the window', async () => {
    const w = windowOf(rows())
    await w.drag('dl-1')
    expect(w.calls).toEqual(['close', 'drag'])
    expect(ui.startDrag.mock.calls).toEqual([[w.webContents, at('a.pdf'), ICON]])
  })

  it.each(['dl-99', 'dl-2'])('does nothing and says nothing for %s', async (id) => {
    const w = windowOf(rows())
    await w.drag(id)
    expect([w.calls, w.toast.mock.calls, ui.dragIcon.mock.calls]).toEqual([[], [], []])
  })

  it('says that the file is gone, or that it is no longer a file', async () => {
    const w = windowOf(rows())
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await w.drag('dl-5')
    await w.drag('dl-6')
    expect(w.toast.mock.calls.map((c) => c[0])).toEqual([expect.stringContaining('gone.pdf'), t('browser.filename-n-est-plus-un-fichier', { filename: 'link.pdf' })])
    expect(ui.startDrag).not.toHaveBeenCalled()
  })

  it('drags only the downloads of its own window: a private window and a normal one do not see each other’s', async () => {
    const normal = windowOf([row('dl-1', 'a.pdf')])
    const privateOne = windowOf([row('dl-8', 'a.pdf')], true)
    await normal.drag('dl-8')
    await privateOne.drag('dl-1')
    expect(ui.startDrag).not.toHaveBeenCalled()
    await privateOne.drag('dl-8')
    expect(ui.startDrag).toHaveBeenCalledTimes(1)
  })

  it('does nothing without the popover on screen, nor once it was left while the icon was being asked for', async () => {
    const w = windowOf(rows())
    w.state.panel = null
    await w.drag('dl-1')
    w.state.panel = 'downloads'
    ui.dragIcon.mockImplementation(async () => ((w.state.panel = null), ICON))
    await w.drag('dl-1')
    expect(ui.startDrag).not.toHaveBeenCalled()
  })

  it('judges the file again after its icon: one swapped for a link meanwhile does not leave', async () => {
    writeFileSync(at('swapped.pdf'), 'b')
    const w = windowOf([row('dl-9', 'swapped.pdf')])
    ui.dragIcon.mockImplementation(async () => {
      unlinkSync(at('swapped.pdf'))
      symlinkSync(at('secret'), at('swapped.pdf'))
      return ICON
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await w.drag('dl-9')
    expect(ui.startDrag).not.toHaveBeenCalled()
    expect(w.calls).toEqual([])
  })

  it('says it when the system refuses to start the drag', async () => {
    const w = windowOf(rows())
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    ui.startDrag.mockImplementation(() => {
      throw new Error('no drag')
    })
    await w.drag('dl-1')
    expect(w.toast).toHaveBeenCalledWith(t('browser.impossible-de-faire-glisser-filename', { filename: 'a.pdf' }))
    expect(logged).toHaveBeenCalled()
  })
})
