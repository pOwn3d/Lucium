// « Signaler un problème… » on the page of a crashed tab (PageErrors in error-pages.ts), run on a page without Electron (page-errors.test-support.ts):
// offered where the host has the sheet, answered by the nonce of the page only, and handed by the engine to the opener the shell gave it.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ERROR_SCHEME } from '@shared/error-pages'
import { engineForPages } from './electron-page.test-support'
import { FakeContents, FakeCover, fakeHost, settle } from './page-errors.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ clipboard: { writeText: vi.fn() }, shell: { openExternal: vi.fn(async () => undefined) } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('./page-cover', async () => ({ PageCover: (await import('./page-errors.test-support')).FakeCover }))

const { PageErrors } = await import('./error-pages')
const { ElectronEngine } = await import('./electron-engine')

function crashed(host: ReturnType<typeof fakeHost> & { problemReporter?: () => (() => void) | undefined }) {
  const wc = new FakeContents()
  new PageErrors(wc as never, host as never)
  wc.url = 'https://site.example/'
  wc.emit('render-process-gone', {}, { reason: 'crashed' })
  return FakeCover.made.at(-1)!
}

beforeEach(() => {
  FakeCover.made = []
})

describe('the page of a crashed tab: « Signaler un problème… »', () => {
  it('opens the sheet on a click, and leaves the page of the crash under it', async () => {
    const open = vi.fn()
    const host = { ...fakeHost(), problemReporter: () => open }
    const cover = crashed(host)
    await settle()
    cover.click('report')
    expect(open).toHaveBeenCalledOnce()
    expect(host.reload).not.toHaveBeenCalled()
  })

  it('is neither drawn nor answered where there is no such sheet (a popup, a private window)', async () => {
    for (const problemReporter of [undefined, () => undefined]) {
      const cover = crashed({ ...fakeHost(), ...(problemReporter ? { problemReporter } : {}) })
      await settle()
      expect(cover.loaded.at(-1)).not.toContain(`${ERROR_SCHEME}report`)
      expect(() => cover.click('report')).not.toThrow()
    }
  })

  it('is wired from the engine to the opener the shell gave it, under the id of the page', async () => {
    const world = await engineForPages({ ready: null })
    const { view } = world.create('t1')
    const wc = view.webContents
    const open = vi.fn()
    const reporter = vi.fn(() => open)
    ;(ElectronEngine.prototype as unknown as Record<string, (this: unknown, r: (pageId: string) => (() => void) | undefined) => void>)['setProblemReporter']!.call(world.engine, reporter)
    wc.emit('render-process-gone', {}, { reason: 'crashed' })
    await settle()
    const cover = FakeCover.made.at(-1)!
    cover.click('report')
    expect(reporter).toHaveBeenCalledWith('t1')
    expect(open).toHaveBeenCalledOnce()
  })
})

describe('an error page over the answer to a form', () => {
  it('sends nothing again on « Recharger » or « Réessayer »: the shell says it, and the page stays', async () => {
    const formKept = vi.fn(() => true)
    const host = { ...fakeHost(), formKept }
    crashed(host).click('reload')
    expect(formKept).toHaveBeenCalledTimes(1)
    expect(host.reload).not.toHaveBeenCalled()
    formKept.mockReturnValue(false)
    crashed(host).click('reload')
    expect(host.reload).toHaveBeenCalledTimes(1)
  })
})

describe('the page of a crashed tab: « Ouvrir le gestionnaire de tâches »', () => {
  it('opens the task manager on a click, and is not drawn where the window has none', async () => {
    const open = vi.fn()
    const cover = crashed({ ...fakeHost(), taskManager: () => open } as never)
    await settle()
    cover.click('tasks')
    expect(open).toHaveBeenCalledOnce()
    const without = crashed({ ...fakeHost(), taskManager: () => undefined } as never)
    await settle()
    expect(without.loaded.at(-1)).not.toContain(`${ERROR_SCHEME}tasks`)
  })

  it('is wired from the engine to the opener the shell gave it, under the id of the page', async () => {
    const world = await engineForPages({ ready: null })
    const { view } = world.create('t1')
    const open = vi.fn()
    const opener = vi.fn(() => open)
    ;(ElectronEngine.prototype as unknown as Record<string, (this: unknown, r: (pageId: string) => (() => void) | undefined) => void>)['setTaskManagerOpener']!.call(world.engine, opener)
    view.webContents.emit('render-process-gone', {}, { reason: 'crashed' })
    await settle()
    FakeCover.made.at(-1)!.click('tasks')
    expect(opener).toHaveBeenCalledWith('t1')
    expect(open).toHaveBeenCalledOnce()
  })
})

describe('the address of a refused certificate', () => {
  it('is announced once the refusal can be read, so that the address bar never shows a padlock over it', () => {
    const wc = new FakeContents()
    const host = fakeHost()
    const errors = new PageErrors(wc as never, host as never)
    const seen: Array<[boolean, string | undefined]> = []
    host.announceUrl.mockImplementation(() => void seen.push([errors.showsErrorPage(), errors.loadFailure()?.kind]))
    wc.fail('https://bad.example/', -202, 'ERR_CERT_AUTHORITY_INVALID')
    expect(seen).toEqual([[true, 'certificate']])
  })
})

describe('the certificate page: « Revenir en lieu sûr »', () => {
  const failOn = (canGoBack: boolean) => {
    const wc = new FakeContents()
    wc.canGoBack = canGoBack
    const host = fakeHost()
    new PageErrors(wc as never, host as never)
    wc.fail('https://bad.example/', -202, 'ERR_CERT_AUTHORITY_INVALID')
    wc.click('back')
    return { wc, host }
  }

  it('goes back to the page before, where there is one', () => {
    const { wc, host } = failOn(true)
    expect(host.goBack).toHaveBeenCalledOnce()
    expect(wc.loadURL).not.toHaveBeenCalled()
  })

  it('leaves for an empty page where there is none', () => {
    const { wc, host } = failOn(false)
    expect(host.goBack).not.toHaveBeenCalled()
    expect(wc.loadURL).toHaveBeenCalledWith('about:blank')
  })
})
