// @vitest-environment happy-dom
// The sheet of the six essential shortcuts (Help › Essential Keyboard Shortcuts), and what the sheet of ⌘/ says and finds by key.

import { createElement } from 'react'
import { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { frenchSpaces } from '@shared/french-typography'
import { essentialCards, essentialPressed } from '@shared/essential-shortcuts'
import { shortcutSheet } from '@shared/shortcut-help'
import { defaultSettings, type Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, opened: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({ closeOverlay: () => void holder.opened.push('close'), openOverlay: (request: unknown) => void holder.opened.push(request) }),
  useSnapshot: () => holder.snapshot
}))

import { EssentialShortcuts } from './EssentialShortcuts'
import { ShortcutHelp } from './ShortcutHelp'

let mounted: Mounted | null = null
const snapshotWith = (patch: Partial<Settings> = {}): void => {
  holder.snapshot = { state: { ...createInitialState({ now: 0, newId: () => 'x' }), settings: { ...defaultSettings(), ...patch } }, platform: 'darwin' }
}
beforeEach(() => {
  setLanguage('fr')
  holder.opened.length = 0
  snapshotWith()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const open = (): HTMLElement => (mounted = mount(createElement(EssentialShortcuts))).container
const press = (init: KeyboardEventInit): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  act(() => void document.body.dispatchEvent(event))
  return event
}
const cardsOf = (root: HTMLElement): string[] => [...root.querySelectorAll('.es-card')].map((card) => `${card.querySelector('kbd, .es-none')!.textContent} ${card.querySelector('.es-label')!.textContent}`)
const tried = (root: HTMLElement): string[] => [...root.querySelectorAll('.es-card.tried')].map((card) => card.getAttribute('data-command')!)

describe('the six essential shortcuts', () => {
  it('are six cards in the order of the plate, with the keys in force', () => {
    const root = open()
    expect(cardsOf(root)).toEqual(['⌘T Nouvel onglet', '⌃⇥ Onglet d’avant', '⌥⌘→ Espace suivant', '⌘W Fermer l’onglet', '⌘S Masquer la barre', '⌥⌘N Mini-fenêtre'])
    expect(root.querySelector('h2')!.textContent!.replace(/\s/g, ' ')).toBe('Les 6 raccourcis essentiels')
    expect(tried(root)).toEqual([])
  })

  // ⌘L is the key of the command bar in the menus, the landmarks and the sheet of ⌘/: one name for two keys told the reader two things.
  it.each(['fr', 'en', 'es'] as const)('name ⌘T as its command is named, and not as the bar of ⌘L (%s)', (language) => {
    setLanguage(language)
    const label = t(essentialCards(undefined, { tabCycleRecent: true }, 'darwin').find((card) => card.id === 'newTab')!.label)
    expect(label.toLowerCase()).toBe(t('menu.nouvel-onglet').replace('…', '').toLowerCase())
    expect(label).not.toBe(t('landmarks.barre'))
  })

  it('light the card of the key pressed, and keep the press from the menu', () => {
    const root = open()
    const event = press({ key: 'w', code: 'KeyW', metaKey: true })
    expect(event.defaultPrevented).toBe(true)
    expect(tried(root)).toEqual(['closeTab'])
    expect(root.querySelector('.es-card.tried .es-done')!.textContent).toBe('✓ Essayé')
    press({ key: 't', code: 'KeyT', metaKey: true })
    expect(tried(root)).toEqual(['newTab', 'closeTab'])
  })

  it('leave a key that is none of theirs alone', () => {
    const root = open()
    const event = press({ key: 'q', code: 'KeyQ', metaKey: true })
    expect(event.defaultPrevented).toBe(false)
    expect(tried(root)).toEqual([])
  })

  it('follow the key the user chose, and say « Aucun » for a command without one', () => {
    const cards = essentialCards({ closeTab: 'CmdOrCtrl+Alt+K', toggleSidebar: '' }, { tabCycleRecent: true }, 'darwin')
    expect(essentialPressed(cards, { key: 'k', code: 'KeyK', metaKey: true, altKey: true, ctrlKey: false, shiftKey: false }, 'darwin')).toBe('closeTab')
    expect(essentialPressed(cards, { key: 'w', code: 'KeyW', metaKey: true, altKey: false, ctrlKey: false, shiftKey: false }, 'darwin')).toBeNull()
    snapshotWith({ keyBindings: { toggleSidebar: '' } })
    expect(cardsOf(open())[4]).toBe('Aucun Masquer la barre')
  })

  it('says under « Onglet d’avant » that its function is off', () => {
    snapshotWith({ tabCycleRecent: false })
    expect(open().querySelector('[data-command="recentTab"] .es-note')).not.toBeNull()
  })

  it('leads to every shortcut: the sheet of ⌘/, or the list of the Settings when that function is off', () => {
    const click = (root: HTMLElement): void => act(() => [...root.querySelectorAll('button')].find((button) => button.textContent === 'Tous les raccourcis')!.click())
    click(open())
    expect(holder.opened).toEqual(['close', { panel: 'shortcuts' }])
    mounted!.unmount()
    holder.opened.length = 0
    snapshotWith({ shortcutHelp: false })
    click(open())
    expect(holder.opened).toEqual(['close', { panel: 'settings', pane: 'keyboard', anchor: 'shortcuts' }])
  })
})

describe('the sheet of ⌘/ (plate KS01)', () => {
  it('is 760 px, says what the search takes, and names what its link changes', () => {
    const markup = renderToStaticMarkup(createElement(ShortcutHelp))
    expect(markup).toContain('data-width="760"')
    expect(markup).toContain('placeholder="Chercher une commande ou une touche"')
    expect(markup).toContain(frenchSpaces('>Modifier les raccourcis…</button>'))
  })

  it.each(['⌘R', 'commande R', 'cmd r'])('is searched by key: « %s » finds « Actualiser »', (query) => {
    const found = shortcutSheet(undefined, defaultSettings(), 'darwin', query).groups.flatMap((group) => group.rows.map((row) => row.id))
    expect(found).toContain('reload')
    expect(found).not.toContain('newTab')
  })
})
