// @vitest-environment happy-dom
// « Personnaliser la barre d'outils… »: the bar draws what the layout says, and the sheet edits it from the keyboard.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import { defaultToolbarLayout, moveSlot, type ToolbarLayout } from '@shared/toolbar-layout'
import { sameToolbar } from '@shared/row-equality'
import { mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ layout: undefined as unknown, sent: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({ showMenu: () => undefined, openOverlay: () => undefined, closeOverlay: () => undefined, dispatch: (action: unknown) => void holder.sent.push(action) }),
  useSnapshot: () => ({ private: false, state: { settings: { toolbarLayout: holder.layout } } })
}))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: () => ({}) }))
vi.mock('./ExtensionActions', () => ({ ExtensionActions: () => null, openExtensionsPopover: () => undefined }))

import { Toolbar } from './Toolbar'
import { ToolbarSheet } from './ToolbarSheet'

const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: true }
const props = { space, current: tab, runtime, sidebarVisible: false, fullUrl: false, draggable: false }

let mounted: Mounted | null = null
const bar = (layout?: ToolbarLayout): HTMLElement => (mounted = mount(createElement(Toolbar, { ...props, layout }))).container
const classes = (root: HTMLElement, group: string): string[] => [...root.querySelectorAll(`${group} button`)].map((b) => b.getAttribute('aria-label')!)

beforeEach(() => {
  setLanguage('fr')
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  holder.sent = []
  holder.layout = defaultToolbarLayout()
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.unstubAllGlobals()
})

describe('the bar', () => {
  it('is by default the bar as it was', () => {
    const root = bar()
    expect(classes(root, '.tb-left')).toEqual(['Afficher la barre latérale', 'Précédent', 'Suivant', 'Actualiser'])
    expect(classes(root, '.tb-right')).toEqual(['Infos et protection du site', 'Extensions', 'Plus d’actions'])
    expect(root.querySelector('.tb-link')).not.toBeNull()
  })

  it('leaves out the hidden buttons and keeps the arrows, the address and « Plus d’actions »', () => {
    const root = bar({ order: defaultToolbarLayout().order, hidden: ['sidebar', 'reload', 'link', 'site', 'extensions'] })
    expect(classes(root, '.tb-left')).toEqual(['Précédent', 'Suivant'])
    expect(classes(root, '.tb-right')).toEqual(['Plus d’actions'])
    expect(root.querySelector('.tb-url')).not.toBeNull()
    expect(root.querySelector('.tb-link')).toBeNull()
  })

  it('draws a moved button on the other side of the address', () => {
    const root = bar({ order: ['nav', 'site', 'extensions', 'address', 'reload'], hidden: [] })
    expect(classes(root, '.tb-left')).toEqual(['Afficher la barre latérale', 'Précédent', 'Suivant', 'Infos et protection du site', 'Extensions'])
    expect(classes(root, '.tb-right')).toEqual(['Actualiser', 'Plus d’actions'])
  })

  it('keeps a button moved after « Extensions » after it, before « Plus d’actions »', () => {
    // The default bar after « Descendre Infos et protection du site ».
    const root = bar(moveSlot(defaultToolbarLayout(), 'site', 1))
    expect(classes(root, '.tb-right')).toEqual(['Extensions', 'Infos et protection du site', 'Plus d’actions'])
  })

  it('draws « Extensions » between the two buttons around it', () => {
    const root = bar({ order: ['nav', 'address', 'site', 'extensions', 'reload'], hidden: [] })
    expect(classes(root, '.tb-right')).toEqual(['Infos et protection du site', 'Extensions', 'Actualiser', 'Plus d’actions'])
  })

  it('is drawn again when the layout changes', () => {
    const same = { ...props, runtime }
    expect(sameToolbar({ ...same, layout: defaultToolbarLayout() }, { ...same, layout: defaultToolbarLayout() })).toBe(true)
    expect(sameToolbar({ ...same, layout: defaultToolbarLayout() }, { ...same, layout: { order: defaultToolbarLayout().order, hidden: ['link'] } })).toBe(false)
  })
})

describe('the sheet', () => {
  const sheet = (): HTMLElement => (mounted = mount(createElement(ToolbarSheet))).container
  const click = (element: Element) => act(() => void element.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  const sentLayout = () => (holder.sent.at(-1) as { patch: { toolbarLayout: ToolbarLayout } }).patch.toolbarLayout

  it('unchecks a button', () => {
    const root = sheet()
    const boxes = [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
    expect(boxes.map((box) => box.parentElement!.textContent)).toEqual(['Actualiser', 'Infos et protection du site', 'Extensions', 'Barre latérale (quand elle est masquée)', 'Copier l’adresse'])
    click(boxes[0]!)
    expect(sentLayout().hidden).toEqual(['reload'])
  })

  it('moves a button with « Descendre », says where it went, and gives the focus back once the order is drawn', () => {
    const root = sheet()
    const down = root.querySelector<HTMLButtonElement>('[aria-label="Descendre Actualiser"]')!
    down.focus()
    click(down)
    expect(sentLayout().order).toEqual(['nav', 'address', 'reload', 'site', 'extensions'])
    expect(root.querySelector('[role="status"]')!.textContent).toMatch(/^Actualiser\s: position 3 sur 5$/)
    down.blur()
    holder.layout = sentLayout()
    mounted!.rerender(createElement(ToolbarSheet))
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Descendre Actualiser')
  })

  it('puts the default buttons back', () => {
    holder.layout = { order: ['nav', 'address', 'reload', 'site', 'extensions'], hidden: ['link'] }
    const root = sheet()
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Remettre les boutons par défaut')!)
    expect(sentLayout()).toEqual(defaultToolbarLayout())
  })
})
