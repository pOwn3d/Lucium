// The preference of a page prepared for a Space of its own is fixed when the page is made: the engine must set it from what the shell asks,
// and only then; a private window must hand the request on; a page taken over from another window was made without it. The real methods are run.
import { describe, expect, it, vi } from 'vitest'
import { engineForPages, FakePageContents, madeViews } from './electron-page.test-support'
import { ElectronOpenedWindow } from './popup-windows'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const pageEvents = () => ({ update: vi.fn(), focused: vi.fn(), domReady: vi.fn(), searchSelection: vi.fn(), found: vi.fn(), openWindow: vi.fn() })

async function privateEngine() {
  const { engine } = await engineForPages()
  const { ElectronEngine } = await import('./electron-engine')
  const createPage = (ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => { ownSpace?: boolean }>)['createPage']!
  return { engine, create: (opts: Record<string, unknown>) => createPage.call(engine, { id: 'tab-1', profileId: 'private', ...opts }, pageEvents()) }
}
const resizeDisabled = () => (madeViews.at(-1)!.options.webPreferences as { disableHtmlFullscreenWindowResize?: boolean }).disableHtmlFullscreenWindowResize

describe('a page made for a Space of its own', () => {
  it('gets the preference only when the shell asks for it', async () => {
    const { create } = await privateEngine()
    expect(create({ ownSpace: true }).ownSpace).toBe(true)
    expect(resizeDisabled()).toBe(true)
    expect(create({}).ownSpace).toBe(false)
    expect(resizeDisabled()).toBe(false)
  })

  it('does not claim the preference for a window taken over from a page: it was made without it', async () => {
    const { engine, create } = await privateEngine()
    const session = (engine.scopes as Map<string, { session: object }>).get('private')!.session
    const adopt = new ElectronOpenedWindow(Object.assign(new FakePageContents(), { session }) as never)
    expect(create({ ownSpace: true, adopt }).ownSpace).toBe(false)
  })

  it('is asked for by the pages of a private window too', async () => {
    const { EphemeralScope } = await import('./ephemeral-scope')
    const host = { createPage: vi.fn(() => ({})) }
    const scope = new EphemeralScope(host as never, { key: 'private', prefix: 'private/', windowId: 'main', session: {} } as never)
    scope.createPage({ id: 'a', profileId: 'default', ownSpace: true }, pageEvents() as never)
    scope.createPage({ id: 'b', profileId: 'default' }, pageEvents() as never)
    const asked = (host.createPage.mock.calls as unknown as Array<[{ ownSpace?: boolean }]>).map(([opts]) => opts.ownSpace)
    expect(asked).toEqual([true, undefined])
  })
})
