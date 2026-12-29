// The header of a site opened as an application (mock-up WA01), rendered to markup (no window): three buttons, the pill and « Ouvrir dans Lucium »
// off the application's site, and the read-only address bar of ⌘L. The window behind it is main/shell/web-apps.ts.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { LittleCommand, LittleState } from '@shared/ipc'
import { elementsOf } from './render.test-support'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))
vi.mock('./root', () => ({ mountRoot: () => undefined }))
vi.mock('./surface', () => ({ lockDocumentDrops: () => undefined }))
vi.mock('./tip-delegate', () => ({ installTips: () => undefined }))

beforeAll(() => {
  vi.stubGlobal('window', { lucium: {} })
  vi.stubGlobal('location', { search: '?app=1' })
  vi.stubGlobal('document', { body: {} })
})
afterAll(() => vi.unstubAllGlobals())

const state: LittleState = { id: 'webapp-1', url: 'https://mail.example.com/inbox', title: 'Messagerie', canGoBack: true, canGoForward: true, bar: false, downloads: [], spaces: [], app: { name: 'Messagerie' } }

async function bar(over: Partial<LittleState> = {}) {
  const { WebAppBar } = await import('./littlearc')
  const sent: LittleCommand[] = []
  const element = createElement(WebAppBar, { state: { ...state, ...over }, act: (command: LittleCommand) => void sent.push(command) })
  const press = (label: string): void => {
    const button = elementsOf(element).find((one) => one.type === 'button' && (one.props['aria-label'] === label || one.props['children'] === label))!
    ;(button.props['onClick'] as () => void)()
  }
  return { markup: renderToStaticMarkup(element), sent, press }
}

describe('the header of an application window', () => {
  it('has the name of the application and three buttons: back, reload, the menu', async () => {
    const { markup, sent, press } = await bar()
    expect(markup).toContain('<span class="wa-name">Messagerie</span>')
    expect(markup.split('<button').length - 1).toBe(3)
    for (const label of ['Page précédente', 'Actualiser', 'Plus d’actions']) if (markup.includes(`aria-label="${label}"`)) press(label)
    expect(sent.slice(-2)).toEqual(['reload', 'app-menu'])
    expect(markup).not.toContain('wa-outside')
  })

  it('draws the bands around a rounded page, and none without one', async () => {
    const { markup } = await bar({ rounded: { room: { x: 0, y: 38, width: 1000, height: 662 }, page: { x: 0, y: 69, width: 1000, height: 600 } } })
    expect(markup).toContain('<div class="rounded-room" aria-hidden="true" style="left:0;top:38px;width:1000px;height:662px"><div style="left:0;top:31px;width:1000px;height:600px">')
    expect((await bar()).markup).not.toContain('rounded-room')
  })

  it('names the host of a page off the site and offers « Ouvrir dans Lucium »', async () => {
    const { markup, sent, press } = await bar({ outside: 'autre-site.example' })
    expect(markup).toContain('class="wa-outside"')
    expect(markup).toContain('autre-site.example')
    press('Ouvrir dans Lucium')
    expect(sent).toEqual(['open-in-main'])
  })

  it('shows the address, read only, with « Copier », in place of the name', async () => {
    const { markup, sent, press } = await bar({ addressBar: true })
    expect(markup).toMatch(/<input class="wa-address-field" readOnly=""[^>]*aria-label="Adresse de la page"[^>]*value="https:\/\/mail\.example\.com\/inbox"/)
    expect(markup).not.toContain('wa-name')
    press('Copier')
    expect(sent).toEqual(['copy-url'])
  })
})
