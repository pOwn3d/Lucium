// The question before a window closes with pages that hold input not sent (unsent-close.ts), over stand-ins of the windows. Which pages hold some:
// browser-resources-windows.test.ts. The wiring of the main window put away on macOS: main-window-away.test.ts.

import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'

const box = vi.hoisted(() => ({ showMessageBox: vi.fn(async () => ({ response: 1 })) }))
vi.mock('electron', () => ({ dialog: box }))

import { t } from '@shared/i18n'
import { UnsentCloseGuard, type UnsentCloseHost } from './unsent-close'
import type { WindowRecord } from './windows'

class FakeWindow extends EventEmitter {
  destroyed = false
  isDestroyed(): boolean {
    return this.destroyed
  }
  close(): void {
    const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true } }
    this.emit('close', event)
    if (!event.defaultPrevented) this.destroyed = true
  }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function windowOf(kind: WindowRecord['kind'], sites: string[] | null, answer: number | null = 1) {
  const win = new FakeWindow()
  const askSheet = vi.fn((_content: { title: string; lines: string[]; buttons: string[] }) => (answer === null ? null : Promise.resolve({ response: answer, checked: false })))
  const unsentSites = vi.fn((_closing: string) => (sites === null ? null : Promise.resolve(sites)))
  return { win, askSheet, unsentSites, record: { id: kind, kind, win, browser: { askSheet, unsentSites } } as unknown as WindowRecord }
}
function guard(over: Partial<UnsentCloseHost> = {}) {
  const answered = vi.fn()
  return { answered, guard: new UnsentCloseGuard({ quitting: () => false, quits: () => false, privateWindows: () => [], answered, ...over }) }
}

afterEach(() => {
  vi.restoreAllMocks()
  box.showMessageBox.mockClear()
})

describe('closing a window whose pages hold input not sent', () => {
  it('closes at once when no page has anything to say', () => {
    const w = windowOf('window', null)
    guard().guard.watch(w.record)
    w.win.close()
    expect(w.win.destroyed).toBe(true)
  })

  it('closes without a question once the pages said they hold nothing', async () => {
    const w = windowOf('window', [])
    guard().guard.watch(w.record)
    w.win.close()
    expect(w.win.destroyed).toBe(false)
    await settle()
    expect(w.askSheet).not.toHaveBeenCalled()
    expect(w.win.destroyed).toBe(true)
  })

  it('names the site, from one page on, and stays open on « Revenir aux pages »; asked again the next time', async () => {
    const w = windowOf('window', ['editor.example'], 1)
    guard().guard.watch(w.record)
    w.win.close()
    // A second click on the red button while the question is open does not stack another one, and does not close the window.
    w.win.close()
    await settle()
    expect(w.unsentSites).toHaveBeenCalledExactlyOnceWith('window')
    expect(w.askSheet.mock.calls[0]![0]).toMatchObject({ lines: ['editor.example'], buttons: [t('leave.close-window'), t('leave.back-to-pages')] })
    expect(w.win.destroyed).toBe(false)
    w.win.close()
    await settle()
    expect(w.askSheet).toHaveBeenCalledTimes(2)
  })

  it('closes on « Fermer la fenêtre », and tells the question about several tabs that it was answered', async () => {
    const w = windowOf('window', ['editor.example'], 0)
    const g = guard()
    g.guard.watch(w.record)
    w.win.close()
    await settle()
    expect(w.win.destroyed).toBe(true)
    expect(g.answered).toHaveBeenCalledExactlyOnceWith(w.record)
  })

  it('asks with the box of the system when the window cannot draw the sheet', async () => {
    const w = windowOf('window', ['editor.example'], null)
    box.showMessageBox.mockResolvedValueOnce({ response: 0 })
    guard().guard.watch(w.record)
    w.win.close()
    await settle()
    expect(box.showMessageBox).toHaveBeenCalledTimes(1)
    expect(w.win.destroyed).toBe(true)
  })

  it('asks, for the main window, about every window it takes with it; a private one without its sites', async () => {
    const main = windowOf('main', ['editor.example'], 1)
    const secret = windowOf('private', ['secret.example'])
    guard({ privateWindows: () => [secret.record] }).guard.watch(main.record)
    main.win.close()
    await settle()
    expect(main.unsentSites).toHaveBeenCalledWith('group')
    expect(main.askSheet.mock.calls[0]![0].lines).toEqual(['editor.example', t('leave.private-page')])
  })

  it('leaves a quit, a window whose close quits, and a close another question holds alone', () => {
    for (const host of [{ quitting: () => true }, { quits: () => true }]) {
      const w = windowOf('main', ['editor.example'])
      guard(host).guard.watch(w.record)
      w.win.close()
      expect(w.win.destroyed).toBe(true)
    }
    const held = windowOf('window', ['editor.example'])
    held.win.on('close', (event: { preventDefault(): void }) => event.preventDefault())
    guard().guard.watch(held.record)
    held.win.close()
    expect(held.unsentSites).not.toHaveBeenCalled()
  })

  it('stays open, and says why in the log, when the pages could not be asked about', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const w = windowOf('window', [])
    w.unsentSites.mockImplementation(() => Promise.reject(new Error('gone')))
    guard().guard.watch(w.record)
    w.win.close()
    await settle()
    expect(w.win.destroyed).toBe(false)
    expect(error).toHaveBeenCalledWith(expect.stringContaining('stays open'), expect.any(Error))
  })
})
