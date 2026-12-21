// A `mailto:` link of a page when the user chose a web mail service (shared/mail-handler.ts), on a real `ElectronPage` over stand-ins
// (electron-page.test-support.ts): on a click it opens in a tab of that service, without a click nothing opens, and with no service it goes to the system as ever.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePage, openExternal, settle } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const SERVICE = 'https://mail.example/compose?to=%s'
const LINK = 'mailto:ada@example.com?subject=Secret%20plan'

let warn: ReturnType<typeof vi.spyOn>
let info: ReturnType<typeof vi.spyOn>
let error: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  openExternal.mockReset()
  openExternal.mockResolvedValue(undefined)
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
  error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('a mail link when the user chose a web mail service', () => {
  it('opens in a tab of the service on a click, and never reaches the system', async () => {
    const { wc, events } = await makePage({ mailHandler: () => SERVICE })
    wc.click()
    expect(wc.navigateTo(LINK)).toBe(true)
    await settle()
    expect(events.openWindow).toHaveBeenCalledExactlyOnceWith(`https://mail.example/compose?to=${encodeURIComponent(LINK)}`, 'foreground', true)
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('opens nothing when no click explains the link, and says so without the address', async () => {
    const { wc, events } = await makePage({ mailHandler: () => SERVICE })
    expect(wc.navigateTo(LINK)).toBe(true)
    await settle()
    expect(events.openWindow).not.toHaveBeenCalled()
    expect(openExternal).not.toHaveBeenCalled()
    expect([...warn.mock.calls, ...info.mock.calls, ...error.mock.calls].flat().join('\n')).not.toMatch(/ada@|Secret/)
  })

  it('uses a click once: the next link without a click opens nothing', async () => {
    const { wc, events } = await makePage({ mailHandler: () => SERVICE })
    wc.click()
    wc.navigateTo(LINK)
    wc.navigateTo(LINK)
    await settle()
    expect(events.openWindow).toHaveBeenCalledTimes(1)
  })

  it('keeps the files of this Mac out of the address it builds', async () => {
    const { wc, events } = await makePage({ mailHandler: () => SERVICE })
    wc.click()
    wc.navigateTo('mailto:ada@example.com?attach=/etc/hosts&subject=Hi')
    await settle()
    const [address] = events.openWindow.mock.calls[0] as [string]
    expect(decodeURIComponent(address)).not.toContain('attach')
    expect(decodeURIComponent(address)).toContain('subject=Hi')
  })

  it('leaves a telephone link to the system', async () => {
    const { wc, events } = await makePage({ mailHandler: () => SERVICE })
    wc.click()
    wc.navigateTo('tel:+33123456789')
    await settle()
    expect(openExternal).toHaveBeenCalledExactlyOnceWith('tel:+33123456789')
    expect(events.openWindow).not.toHaveBeenCalled()
  })
})

describe('a mail link when the user chose nothing', () => {
  it('goes to the system on a click, as it always did', async () => {
    const { wc, events } = await makePage({ mailHandler: () => null })
    wc.click()
    wc.navigateTo(LINK)
    await settle()
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(LINK)
    expect(events.openWindow).not.toHaveBeenCalled()
  })

  it('goes to the system on a click when the page was made with no word of a service', async () => {
    const { wc } = await makePage()
    wc.click()
    wc.navigateTo(LINK)
    await settle()
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(LINK)
  })
})
