// The view of the print preview: its session serves the PDF from memory and nothing else.

import { beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (request: { url: string }) => Response
const handlers = new Map<string, Handler>()
const contents = { on: vi.fn(), setWindowOpenHandler: vi.fn(), loadURL: vi.fn(async (_url: string) => {}), insertCSS: vi.fn(async () => ''), isDestroyed: () => false, close: vi.fn() }
const options: unknown[] = []

vi.mock('electron', () => ({
  session: {
    fromPartition: (partition: string) => ({
      partition,
      protocol: { isProtocolHandled: (scheme: string) => handlers.has(scheme), handle: (scheme: string, handler: Handler) => handlers.set(scheme, handler) },
      setPermissionCheckHandler: () => {},
      setPermissionRequestHandler: () => {}
    })
  },
  WebContentsView: class {
    webContents = contents
    constructor(given: unknown) {
      options.push(given)
    }
  }
}))

const { createPdfPreview } = await import('./pdf-preview')

beforeEach(() => vi.clearAllMocks())

const loaded = (): string => contents.loadURL.mock.calls.at(-1)![0]
const served = (address: string, scheme = 'https'): Response => handlers.get(scheme)!({ url: address })

describe('the view of the print preview', () => {
  it('serves the PDF it shows from memory, and refuses every other request', async () => {
    const preview = createPdfPreview()
    await preview.show(new TextEncoder().encode('%PDF-1'), { grayscale: false })
    expect(loaded()).toMatch(/^https:\/\/print-preview\.invalid\/\d+-1\.pdf#toolbar=0/)
    expect(await served(loaded().split('#')[0]!).text()).toBe('%PDF-1')
    expect(served('https://example.org/').status).toBe(404)
    expect(served('http://example.org/', 'http').status).toBe(404)
    expect(contents.insertCSS).not.toHaveBeenCalled()
  })

  it('forgets the older PDF, and the last one when it is destroyed', async () => {
    const preview = createPdfPreview()
    await preview.show(new Uint8Array([1]), { grayscale: false })
    const first = loaded().split('#')[0]!
    await preview.show(new Uint8Array([2]), { grayscale: true })
    const second = loaded().split('#')[0]!
    expect(served(first).status).toBe(404)
    expect(contents.insertCSS).toHaveBeenCalledTimes(1)
    preview.destroy()
    expect(served(second).status).toBe(404)
    expect(contents.close).toHaveBeenCalled()
  })

  it('goes nowhere from a link, opens no window, and hears Escape', () => {
    const preview = createPdfPreview()
    const escape = vi.fn()
    preview.onEscape(escape)
    const listener = (name: string) => contents.on.mock.calls.find((call) => call[0] === name)![1] as (event: unknown, input?: unknown) => void
    const prevented = vi.fn()
    listener('will-navigate')({ preventDefault: prevented })
    listener('before-input-event')({ preventDefault: prevented }, { type: 'keyDown', key: 'a' })
    listener('before-input-event')({ preventDefault: prevented }, { type: 'keyDown', key: 'Escape' })
    expect(prevented).toHaveBeenCalledTimes(2)
    expect(escape).toHaveBeenCalledTimes(1)
    expect(contents.setWindowOpenHandler.mock.calls[0]![0]()).toEqual({ action: 'deny' })
  })
})
