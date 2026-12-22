import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FILE_OFFER } from '../shared/file-offer'

const ipcRenderer = { send: vi.fn() }
vi.mock('electron', () => ({ ipcRenderer }))

class FakeInput {
  type = 'file'
  isConnected = true
  accept = '.pdf'
  multiple = false
  disabled = false
  webkitdirectory = false
  clicks = 0
  prevented = false
  events: string[] = []
  showPicker(): void {
    this.clicks++
  }
  dispatchEvent(event: Event): boolean {
    this.events.push(event.type)
    return true
  }
  /** A click, the user's or the script's: the listener of the window hears it, then the chooser opens unless cancelled. */
  click({ prevented = false, cancelable = true } = {}): void {
    const event = { defaultPrevented: prevented, cancelable, composedPath: () => [this], preventDefault: () => void (this.prevented = true) }
    this.prevented = false
    listener(event)
    if (!this.prevented && !prevented) this.clicks++
  }
}

let listener: (event: unknown) => void
const activation = { isActive: true }
const page = { visibilityState: 'visible' }
const win: Record<string, unknown> = { addEventListener: (type: string, given: (event: unknown) => void) => void (type === 'click' && (listener = given)) }

beforeEach(async () => {
  vi.resetModules()
  ipcRenderer.send.mockReset()
  activation.isActive = true
  page.visibilityState = 'visible'
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', page)
  vi.stubGlobal('HTMLInputElement', FakeInput)
  vi.stubGlobal('navigator', { userActivation: activation })
  await import('./file-offer')
})
afterEach(() => void vi.unstubAllGlobals())

const call = (name: string): unknown => (win[name] as () => unknown)()

describe('a click on a file field', () => {
  it('is held back and handed over with the accept and the number of files, then its chooser opened once when told to', () => {
    const field = new FakeInput()
    field.multiple = true
    field.click()
    expect(ipcRenderer.send.mock.calls).toEqual([[FILE_OFFER.wanted, '.pdf', true]])
    expect(field.clicks).toBe(0)
    expect(call(FILE_OFFER.reopen)).toBe(true)
    expect(field.clicks).toBe(1)
    expect(ipcRenderer.send).toHaveBeenCalledTimes(1)
    expect(call(FILE_OFFER.reopen)).toBe(false)
  })

  it('is held back whatever the field accepts: the page learns nothing of the files from it', () => {
    for (const accept of ['', '.pdf', '.client-zzz.pdf', 'video/*']) {
      const field = new FakeInput()
      field.accept = accept
      field.click()
      expect(field.clicks, accept).toBe(0)
    }
  })

  it('keeps the field that waits when another is clicked under the sheet, unless it left the document', () => {
    const first = new FakeInput()
    first.click()
    const second = new FakeInput()
    second.click()
    expect([second.clicks, ipcRenderer.send.mock.calls.length]).toEqual([0, 1])
    expect(call(FILE_OFFER.reopen)).toBe(true)
    expect([first.clicks, second.clicks]).toEqual([1, 0])

    first.click()
    first.isConnected = false
    second.click()
    call(FILE_OFFER.reopen)
    expect([first.clicks, second.clicks]).toEqual([1, 1])
  })

  it('says why, and answers no, when the chooser cannot be opened', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const field = new FakeInput()
    field.click()
    field.showPicker = () => {
      throw new Error('InvalidStateError')
    }
    expect(call(FILE_OFFER.reopen)).toBe(false)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[lucium]'), 'InvalidStateError')
    warn.mockRestore()
  })

  it('tells the field that nothing was chosen', () => {
    const field = new FakeInput()
    field.click()
    call(FILE_OFFER.cancel)
    expect(field.events).toEqual(['cancel'])
    expect(call(FILE_OFFER.reopen)).toBe(false)
  })

  it('leaves the chooser to the system when the window cannot be told', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    ipcRenderer.send.mockImplementationOnce(() => {
      throw new Error('closed')
    })
    const field = new FakeInput()
    field.click()
    expect(field.clicks).toBe(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[lucium]'), 'closed')
    warn.mockRestore()
  })

  it('is left alone without a gesture, in a hidden page, when cancelled or not cancelable, or on another field', () => {
    activation.isActive = false
    new FakeInput().click()
    activation.isActive = true
    page.visibilityState = 'hidden'
    new FakeInput().click()
    page.visibilityState = 'visible'
    new FakeInput().click({ prevented: true })
    new FakeInput().click({ cancelable: false })
    for (const change of [{ disabled: true }, { webkitdirectory: true }, { type: 'text' }]) {
      const field = new FakeInput()
      Object.assign(field, change)
      field.click()
    }
    expect(ipcRenderer.send).not.toHaveBeenCalled()
  })
})
