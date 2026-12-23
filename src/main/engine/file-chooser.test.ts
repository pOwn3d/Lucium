import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHOOSER_WAIT_MS, giveFilesToField, type FileChooserDeps } from './file-chooser'
import { OwnSession, type ProtocolDebugger } from './own-session'

afterEach(() => void vi.useRealTimers())

function world() {
  let attached = false
  const listeners: ((event: unknown, method: string, params: unknown, sessionId: string) => void)[] = []
  const sent: [string, unknown?][] = []
  const w = {
    sent,
    listeners,
    fail: '',
    /** What the page's click produces; by default the chooser of the field, node 7. */
    click: (): boolean => {
      w.tell('Page.fileChooserOpened', { backendNodeId: 7, frameId: 'main' })
      return true
    },
    tell: (method: string, params: unknown, sessionId = ''): void => listeners.forEach((listener) => listener({}, method, params, sessionId)),
    attached: () => attached,
    attachElsewhere: () => void (attached = true)
  }
  const dbg = {
    isAttached: () => attached,
    attach: () => void (attached = true),
    detach: () => void (attached = false),
    sendCommand: async (method: string, params?: object) => {
      sent.push(params === undefined ? [method] : [method, params])
      if (method === w.fail) throw new Error(`${method} failed`)
      return method === 'Page.getFrameTree' ? { frameTree: { frame: { id: 'main' } } } : undefined
    },
    on: (name: string, listener: never) => void (name === 'message' && listeners.push(listener)),
    removeListener: (name: string, listener: never) => void (name === 'message' && listeners.includes(listener) && listeners.splice(listeners.indexOf(listener), 1))
  } as unknown as ProtocolDebugger
  const session = new OwnSession(dbg)
  const deps: FileChooserDeps = { debugger: dbg, session, reopen: async () => w.click(), warn: vi.fn() }
  return Object.assign(w, { deps, session })
}

const OFF = ['Page.setInterceptFileChooserDialog', { enabled: false }]

describe('putting a file in the field', () => {
  it('intercepts that one chooser, gives the field the path, and leaves the page its own chooser', async () => {
    const w = world()
    expect(await giveFilesToField(w.deps, ['/d/a.pdf'])).toBe(true)
    expect(w.sent).toEqual([
      ['Page.enable'],
      ['Page.getFrameTree'],
      ['Page.setInterceptFileChooserDialog', { enabled: true }],
      ['DOM.setFileInputFiles', { files: ['/d/a.pdf'], backendNodeId: 7 }],
      OFF
    ])
    expect(w.attached()).toBe(false)
    expect(w.listeners).toEqual([])
  })

  it('gives the chooser back when the field is gone, when the file cannot be set, and when the chooser is of no field', async () => {
    const gone = world()
    gone.click = () => false
    expect(await giveFilesToField(gone.deps, ['/d/a.pdf'])).toBe(false)
    const noField = world()
    noField.click = () => {
      noField.tell('Page.fileChooserOpened', {})
      return true
    }
    expect(await giveFilesToField(noField.deps, ['/d/a.pdf'])).toBe(false)
    const broken = world()
    broken.fail = 'DOM.setFileInputFiles'
    await expect(giveFilesToField(broken.deps, ['/d/a.pdf'])).rejects.toThrow('DOM.setFileInputFiles failed')
    for (const w of [gone, noField, broken]) {
      expect(w.sent.at(-1)).toEqual(OFF)
      expect(w.attached()).toBe(false)
    }
  })

  it('does not wait for ever for a chooser, and does not take one of a frame', async () => {
    vi.useFakeTimers()
    const w = world()
    w.click = () => {
      w.tell('Page.fileChooserOpened', { backendNodeId: 3 }, 'child')
      return true
    }
    const given = giveFilesToField(w.deps, ['/d/a.pdf'])
    await vi.advanceTimersByTimeAsync(CHOOSER_WAIT_MS)
    expect(await given).toBe(false)
    expect(w.sent.map(([method]) => method)).not.toContain('DOM.setFileInputFiles')
    expect(w.sent.at(-1)).toEqual(OFF)
  })

  it('gives nothing to a chooser another frame of the page opens', async () => {
    vi.useFakeTimers()
    const w = world()
    w.click = () => {
      w.tell('Page.fileChooserOpened', { backendNodeId: 3, frameId: 'ad' })
      return true
    }
    const given = giveFilesToField(w.deps, ['/d/a.pdf'])
    await vi.advanceTimersByTimeAsync(CHOOSER_WAIT_MS)
    expect(await given).toBe(false)
    expect(w.sent.map(([method]) => method)).not.toContain('DOM.setFileInputFiles')
  })

  it('turns the interception off in a session that stays for another use', async () => {
    const w = world()
    w.session.acquire('color-scheme')
    await giveFilesToField(w.deps, ['/d/a.pdf'])
    expect(w.sent.at(-1)).toEqual(OFF)
    expect(w.attached()).toBe(true)
  })

  it('never takes the session of another debugger, and runs one at a time', async () => {
    const other = world()
    other.attachElsewhere()
    expect(await giveFilesToField(other.deps, ['/d/a.pdf'])).toBe(false)
    expect(other.sent).toEqual([])
    const w = world()
    const first = giveFilesToField(w.deps, ['/d/a.pdf'])
    expect(await giveFilesToField(w.deps, ['/d/b.pdf'])).toBe(false)
    expect(await first).toBe(true)
  })

  it('logs when the page cannot be given its chooser back', async () => {
    const w = world()
    let calls = 0
    const send = w.deps.debugger.sendCommand
    w.deps.debugger.sendCommand = async (method, params) => {
      if (method === 'Page.setInterceptFileChooserDialog' && ++calls === 2) throw new Error('gone')
      return send(method, params)
    }
    expect(await giveFilesToField(w.deps, ['/d/a.pdf'])).toBe(true)
    expect(w.deps.warn).toHaveBeenCalledWith(expect.stringContaining('file chooser back'), expect.any(Error))
  })
})
