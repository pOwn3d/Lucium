// The menu « Partager la page » (page-commands.ts): Lucium's three actions, then the services of macOS.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'

vi.mock('electron', () => ({ app: {}, BrowserWindow: {}, Menu: {}, webContents: {}, ShareMenu: class {}, screen: {} }))
vi.mock('../platform', () => ({ currentPlatform: () => ({ facts: { shareSheet: true }, accelerator: (id: string) => (id === 'copyUrl' ? 'CmdOrCtrl+Shift+C' : undefined) }) }))
const { shareEntries } = await import('./page-commands')

const url = 'https://journal.example/bien-nommer'
function entries(qrCode: boolean, title = 'Bien nommer ses fichiers') {
  const initial = createInitialState({ now: 0, newId: () => 'x' })
  const spaceId = initial.spaces[0]!.id
  const tab = { id: 't', spaceId, url, title, pinned: false, createdAt: 1, lastActiveAt: 1 }
  const state = { ...initial, tabs: [tab], activeSpaceId: spaceId, activeTabBySpace: { [spaceId]: 't' }, settings: { ...initial.settings, qrCode } }
  const browser = { copyUrl: vi.fn(async () => undefined), openOverlay: vi.fn() }
  return { list: shareEntries(browser, state, url), browser }
}

describe('the menu « Partager la page »', () => {
  it('lists copy, copy as Markdown and the QR code, then the services of macOS, in that order', () => {
    const { list } = entries(true)
    expect(list.map((entry) => entry.type ?? entry.label)).toEqual(['Partager la page', 'Bien nommer ses fichiers · journal.example', 'Copier l’adresse', 'Copier l’adresse en Markdown', 'Code QR de la page…', 'separator', 'Plus de services…', 'Les services viennent de macOS.'])
    expect(list[2]!.accelerator).toBe('CmdOrCtrl+Shift+C')
    expect(list[6]).toMatchObject({ role: 'shareMenu', sharingItem: { urls: [url] } })
  })

  it('does what each line says', () => {
    const { list, browser } = entries(true)
    const choose = (at: number): void => (list[at]!.click as () => void)()
    choose(2)
    choose(3)
    choose(4)
    expect(browser.copyUrl.mock.calls).toEqual([['plain'], ['markdown']])
    expect(browser.openOverlay).toHaveBeenCalledWith({ panel: 'qr', text: url })
  })

  it('leaves the QR code out while that tool is off, and cuts a long title', () => {
    const { list } = entries(false, 'x'.repeat(200))
    expect(list.map((entry) => entry.label)).not.toContain('Code QR de la page…')
    expect(list[1]!.label).toBe(`${'x'.repeat(59)}… · journal.example`)
  })
})
