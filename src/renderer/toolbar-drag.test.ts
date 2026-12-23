// @vitest-environment happy-dom
// Dragging a button of the toolbar (boards PB01, PB02): in the bar, in the sheet, and from the keyboard.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import { defaultToolbarLayout, type ToolbarLayout } from '@shared/toolbar-layout'
import { sameToolbar } from '@shared/row-equality'
import { mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ layout: undefined as unknown, sent: [] as unknown[], clicks: [] as string[], closed: 0 }))
vi.mock('./api', () => ({
  api: () => ({ showMenu: () => undefined, openOverlay: () => void holder.clicks.push('site'), closeOverlay: () => void holder.closed++, nav: () => void holder.clicks.push('reload'), dispatch: (action: unknown) => void holder.sent.push(action) }),
  useSnapshot: () => ({ private: false, state: { settings: { toolbarLayout: holder.layout } } })
}))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: () => ({}) }))
vi.mock('./ExtensionActions', () => ({ ExtensionActions: () => null, openExtensionsPopover: () => undefined }))

import { Toolbar } from './Toolbar'
import { ToolbarSheet } from './ToolbarSheet'

const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: true }

// The bar with the eight buttons of board TB02 taken off: these tests are about the drag itself.
const SHORT: ToolbarLayout = { order: defaultToolbarLayout().order, hidden: ['capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] }

let mounted: Mounted | null = null
const bar = (arrange = true, more: { sidebarVisible?: boolean; sidebarRight?: boolean } = {}): HTMLElement => (mounted = mount(createElement(Toolbar, { layout: holder.layout as ToolbarLayout, space, current: tab, runtime, sidebarVisible: true, fullUrl: false, draggable: false, arrange, ...more }))).container
const sheet = (): HTMLElement => (mounted = mount(createElement(ToolbarSheet))).container
const sent = () => holder.sent.map((action) => (action as { patch: { toolbarLayout: ToolbarLayout } }).patch.toolbarLayout)
const said = () => mounted!.container.querySelector('[role="status"]')!.textContent

// happy-dom lays nothing out: the boxes of the bar are given by what each element is.
const BOXES: [string, number, number][] = [['.page-toolbar, .tbs-strip', 0, 600], ['.tb-reload, [data-slot="reload"]', 70, 28], ['.tb-purge, [data-slot="purge"]', 104, 28], ['[data-slot="address"]', 150, 300], ['[data-slot="site"]', 480, 28], ['[data-slot="extensions"]', 520, 28], ['[data-fixed]', 10, 40]]
const boxOf = (element: Element) => {
  if (element.matches('[aria-label="Afficher la barre latérale"]')) return { left: 560, right: 590, top: 0, bottom: 40 } as DOMRect
  // The palette stands under the bar of the sheet.
  if (element.matches('[aria-labelledby="tbs-palette"]')) return { left: 0, right: 600, top: 200, bottom: 240 } as DOMRect
  const [, left, width] = BOXES.find(([selector]) => element.matches(selector)) ?? ['', 1000, 0]
  return { left, right: left + width, top: 0, bottom: 40 } as DOMRect
}
const pointer = (target: EventTarget, type: string, x: number, y = 20) => act(() => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y })))
const key = (target: EventTarget, name: string) => act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })))
const click = (target: Element) => act(() => void target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })))

beforeEach(() => {
  setLanguage('fr')
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return boxOf(this)
  })
  holder.sent = []
  holder.clicks = []
  holder.closed = 0
  holder.layout = SHORT
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  // The listener that swallows the click of a drag leaves with a timer: it must not reach the next test.
  vi.runAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('dragging in the bar', () => {
  const reload = (root: HTMLElement) => root.querySelector<HTMLElement>('.tb-reload')!

  it('holds the place after 150 ms, shows it where the pointer goes, and saves at the release without a click', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    expect(reload(root).dataset['held']).toBeUndefined()
    act(() => void vi.advanceTimersByTime(150))
    expect(reload(root).dataset['held']).toBe('origin')
    pointer(window, 'pointermove', 500)
    expect(reload(root).dataset['held']).toBe('place')
    expect(reload(root).closest('.tb-right')).not.toBeNull()
    expect(document.querySelector('.tb-ghost.place')).not.toBeNull()
    expect(sent()).toEqual([])
    pointer(window, 'pointerup', 500)
    click(reload(root))
    expect(sent().map((l) => l.order)).toEqual([['nav', 'purge', 'address', 'site', 'reload', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']])
    expect(holder.clicks).toEqual([])
    expect(said()).toBe('Actualiser posé en position 3.')
    expect(document.querySelector('.tb-ghost')).toBeNull()
  })

  it('keeps a press that did not move a click', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    act(() => void vi.advanceTimersByTime(200))
    pointer(window, 'pointerup', 84)
    click(reload(root))
    expect(holder.clicks).toEqual(['reload'])
    expect(sent()).toEqual([])
  })

  it('changes nothing over the address, or after Escape', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 300)
    expect(document.querySelector('.tb-ghost.forbidden')).not.toBeNull()
    expect(root.querySelector('.page-toolbar.arranging.forbidden')).not.toBeNull()
    pointer(window, 'pointerup', 300)
    expect(document.querySelector('.tb-ghost.back')).not.toBeNull()
    act(() => void vi.advanceTimersByTime(200))
    expect(document.querySelector('.tb-ghost')).toBeNull()

    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 500)
    key(window, 'Escape')
    expect(said()).toBe('Déplacement annulé. Actualiser reste en position 1.')
    // The release comes long after the key: its click is still not one.
    act(() => void vi.advanceTimersByTime(1000))
    pointer(window, 'pointerup', 500)
    click(reload(root))
    expect(holder.clicks).toEqual([])
    expect(sent()).toEqual([])
    expect(reload(root).closest('.tb-left')).not.toBeNull()
  })

  it('removes a button released more than 40 px under the bar', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 84, 120)
    expect(document.querySelector('.tb-ghost.remove')!.textContent).toContain('Retirer')
    pointer(window, 'pointerup', 84, 120)
    expect(sent().map((l) => l.hidden)).toEqual([['reload', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']])
    expect(said()).toBe('Actualiser retiré de la barre.')
  })

  it('says at the pickup by the pointer what is in hand, and takes it back after a press that did not move', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    expect(said()).toBe('')
    act(() => void vi.advanceTimersByTime(200))
    expect(said()).toBe('Actualiser, déplacement. Position 1 sur 4. Relâchez pour poser, Échap pour annuler.')
    pointer(window, 'pointerup', 84)
    expect(said()).toBe('')
  })

  it.each([['left', false], ['right', true]])('takes no drop on the button of the sidebar, at the %s', (_side, sidebarRight) => {
    const root = bar(true, { sidebarVisible: false, sidebarRight })
    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 575)
    expect(document.querySelector('.tb-ghost.forbidden')).not.toBeNull()
    pointer(window, 'pointerup', 575)
    expect(sent()).toEqual([])
  })

  it('does not take a shake of 4 px for a drag', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 88)
    expect(document.querySelector('.tb-ghost')).toBeNull()
    pointer(window, 'pointermove', 89)
    expect(document.querySelector('.tb-ghost')).not.toBeNull()
  })

  it.each([['a right click', { button: 2 }], ['a click with Control', { button: 0, ctrlKey: true }]])('does not take in hand on %s', (_what, init) => {
    const root = bar()
    act(() => void reload(root).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 84, clientY: 20, ...init })))
    act(() => void vi.advanceTimersByTime(200))
    pointer(window, 'pointermove', 500)
    expect(document.querySelector('.tb-ghost')).toBeNull()
  })

  it('gives the button back when the window loses the focus', () => {
    const root = bar()
    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 500)
    act(() => void window.dispatchEvent(new Event('blur')))
    expect(said()).toBe('Déplacement annulé. Actualiser reste en position 1.')
    pointer(window, 'pointerup', 500)
    expect(sent()).toEqual([])
  })

  it('is drawn again when it becomes arrangeable', () => {
    const props = { space, current: tab, runtime, sidebarVisible: true, fullUrl: false, draggable: false }
    expect(sameToolbar(props, { ...props, arrange: true })).toBe(false)
  })

  it('does not drag where the bar cannot be arranged', () => {
    const root = bar(false)
    pointer(reload(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 500)
    expect(document.querySelector('.tb-ghost')).toBeNull()
  })
})

describe('the sheet', () => {
  const chip = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('.tbs-strip [data-slot="reload"]')!

  it('takes a button with Space, moves it with the arrows and saves it where it is put down', () => {
    const root = sheet()
    click(chip(root))
    expect(said()).toBe('Actualiser, déplacement. Position 1 sur 4. Flèches gauche et droite pour déplacer, Espace pour poser, Échap pour annuler.')
    key(chip(root), 'ArrowRight')
    expect(said()).toBe('Position 2 sur 4, après Vider le cache du site et recharger.')
    key(chip(root), 'ArrowRight')
    expect(said()).toBe('Position 2 sur 4, après Adresse.')
    key(chip(root), 'ArrowRight')
    expect(said()).toBe('Position 3 sur 4, après Infos et protection du site.')
    expect(sent()).toEqual([])
    click(chip(root))
    expect(sent().map((l) => l.order)).toEqual([['nav', 'purge', 'address', 'site', 'reload', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']])
    expect(said()).toBe('Actualiser posé en position 3.')
  })

  it('gives the button back with Escape and stays open', () => {
    const root = sheet()
    click(chip(root))
    key(chip(root), 'ArrowRight')
    key(chip(root), 'Escape')
    expect(sent()).toEqual([])
    expect(holder.closed).toBe(0)
    expect(chip(root).getAttribute('aria-pressed')).toBe('false')
    expect(said()).toBe('Déplacement annulé. Actualiser reste en position 1.')
  })

  it('keeps the sheet open on an Escape during a pointer drag', () => {
    const root = sheet()
    pointer(chip(root), 'pointerdown', 84)
    pointer(window, 'pointermove', 500)
    key(chip(root), 'Escape')
    expect(holder.closed).toBe(0)
    expect(sent()).toEqual([])
  })

  it('marks nothing as removed while a button of the palette is still over it', () => {
    holder.layout = { order: defaultToolbarLayout().order, hidden: ['reload', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] }
    const root = sheet()
    pointer([...root.querySelectorAll('.tbs-strip button')].find((b) => b.textContent === 'Actualiser')!, 'pointerdown', 84, 220)
    pointer(window, 'pointermove', 100, 220)
    expect(document.querySelector('.tb-ghost.home')).not.toBeNull()
    expect(document.querySelector('.tb-ghost-word')).toBeNull()
    pointer(window, 'pointermove', 100, 20)
    pointer(window, 'pointerup', 100, 20)
    expect(sent().map((l) => l.hidden)).toEqual([['capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']])
  })

  it('puts the button back when the focus goes elsewhere, not when a moved row loses it to nothing', () => {
    const root = sheet()
    click(chip(root))
    key(chip(root), 'ArrowRight')
    const leave = (relatedTarget: Element | null) => act(() => void chip(root).dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget })))
    leave(null)
    expect(chip(root).getAttribute('aria-pressed')).toBe('true')
    leave(root.querySelector('button:not([data-slot="reload"])'))
    expect(chip(root).getAttribute('aria-pressed')).toBe('false')
    expect(said()).toBe('Déplacement annulé. Actualiser reste en position 1.')
    expect(sent()).toEqual([])
  })

  it('says at the pickup from the palette that the button comes from it', () => {
    holder.layout = { order: defaultToolbarLayout().order, hidden: ['reload', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] }
    const root = sheet()
    pointer([...root.querySelectorAll('.tbs-strip button')].find((b) => b.textContent === 'Actualiser')!, 'pointerdown', 84, 220)
    act(() => void vi.advanceTimersByTime(200))
    expect(said()).toBe('Actualiser, déplacement depuis la palette. Relâchez sur la barre pour l’ajouter, Échap pour annuler.')
  })

  it('gives the focus to the button added from the palette', () => {
    holder.layout = { order: defaultToolbarLayout().order, hidden: ['reload', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] }
    const root = sheet()
    const offered = [...root.querySelectorAll<HTMLButtonElement>('.tbs-strip button')].find((b) => b.textContent === 'Actualiser')!
    offered.focus()
    click(offered)
    // The new layout comes back from the main process with the next snapshot.
    holder.layout = SHORT
    mounted!.rerender(createElement(ToolbarSheet))
    expect(document.activeElement).toBe(chip(root))
  })

  it('adds a button back from the palette', () => {
    holder.layout = { order: defaultToolbarLayout().order, hidden: ['reload', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] }
    const root = sheet()
    click([...root.querySelectorAll('.tbs-strip button')].find((b) => b.textContent === 'Actualiser')!)
    expect(sent()).toEqual([SHORT])
    expect(said()).toBe('Actualiser ajouté à la barre, position 1 sur 4.')
  })
})
