// @vitest-environment happy-dom
// « Personnaliser la barre d'outils… »: the bar draws what the layout says, and the sheet edits it from the keyboard.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem } from '@shared/model'
import { setLanguage, t } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import { defaultToolbarLayout, type ToolbarLayout } from '@shared/toolbar-layout'
import { stepSlot } from '@shared/toolbar-drag'
import { sameToolbar } from '@shared/row-equality'
import { mount, type Mounted } from './dom.test-support'
import { iconShapes } from './ui/Icon'

const holder = vi.hoisted(() => ({ layout: undefined as unknown, sent: [] as unknown[], extra: {} as Record<string, unknown> }))
vi.mock('./api', () => ({
  api: () => ({ showMenu: (menu: unknown) => void holder.sent.push({ menu }), openOverlay: (overlay: unknown) => void holder.sent.push({ overlay }), closeOverlay: () => undefined, nav: (command: string) => void holder.sent.push({ nav: command }), annotatePage: () => void holder.sent.push('annotate'), shareSite: () => void holder.sent.push('share'), dispatch: (action: unknown) => void holder.sent.push(action) }),
  useSnapshot: () => ({ private: false, platform: 'darwin', runtime: { tabs: {} }, downloads: [], state: { spaces: [], favorites: [], activeSpaceId: 's', activeTabBySpace: {}, tabs: [], splits: [], settings: { toolbarLayout: holder.layout } }, ...holder.extra })
}))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: (text: string, keys?: string[], _look?: unknown, _side?: unknown, detail?: string) => (detail ? { 'data-tip': [text, detail, ...(keys ?? [])].join('|') } : {}) }))
vi.mock('./ExtensionActions', () => ({ ExtensionActions: () => null, openExtensionsPopover: () => undefined }))

import { Toolbar } from './Toolbar'
import { ToolbarSheet } from './ToolbarSheet'

const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: true }
const props = { space, current: tab, runtime, sidebarVisible: false, fullUrl: false, draggable: false }

/** What the eight buttons of board TB02 leave when all are taken off. */
const OFF: ToolbarLayout['hidden'] = ['purge', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']

let mounted: Mounted | null = null
const bar = (layout?: ToolbarLayout): HTMLElement => (mounted = mount(createElement(Toolbar, { ...props, layout }))).container
const classes = (root: HTMLElement, group: string): string[] => [...root.querySelectorAll(`${group} button`)].map((b) => b.getAttribute('aria-label')!)

beforeEach(() => {
  setLanguage('fr')
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  holder.sent = []
  holder.layout = defaultToolbarLayout()
  holder.extra = {}
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.unstubAllGlobals()
})

describe('the bar', () => {
  it('is by default navigation, the address, « Extensions » and « Plus d’actions »', () => {
    const root = bar()
    expect(classes(root, '.tb-left')).toEqual(['Afficher la barre latérale', 'Précédent', 'Suivant', 'Actualiser'])
    expect(classes(root, '.tb-right')).toEqual(['Extensions', 'Plus d’actions'])
    expect(root.querySelector('.tb-link')).not.toBeNull()
  })

  it('leaves out the hidden buttons and keeps the arrows, the address and « Plus d’actions »', () => {
    const root = bar({ order: defaultToolbarLayout().order, hidden: ['sidebar', 'reload', 'purge', 'star', 'link', 'site', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] })
    expect(classes(root, '.tb-left')).toEqual(['Précédent', 'Suivant'])
    expect(classes(root, '.tb-right')).toEqual(['Plus d’actions'])
    expect(root.querySelector('.tb-url')).not.toBeNull()
    expect(root.querySelector('.tb-link')).toBeNull()
  })

  it('draws a moved button on the other side of the address', () => {
    const root = bar({ order: ['nav', 'downloads', 'extensions', 'address', 'reload', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'], hidden: OFF.filter((button) => button !== 'downloads') })
    expect(classes(root, '.tb-left')).toEqual(['Afficher la barre latérale', 'Précédent', 'Suivant', 'Téléchargements', 'Extensions'])
    expect(classes(root, '.tb-right')).toEqual(['Actualiser', 'Plus d’actions'])
  })

  it('keeps a button moved after « Extensions » after it, before « Plus d’actions »', () => {
    // The default bar after one step of « Téléchargements ».
    const root = bar(stepSlot({ ...defaultToolbarLayout(), hidden: OFF.filter((button) => button !== 'downloads') }, 'downloads', 1))
    expect(classes(root, '.tb-right')).toEqual(['Extensions', 'Téléchargements', 'Plus d’actions'])
  })

  it('draws « Extensions » between the two buttons around it', () => {
    const root = bar({ order: ['nav', 'address', 'downloads', 'extensions', 'reload', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'], hidden: OFF.filter((button) => button !== 'downloads') })
    expect(classes(root, '.tb-right')).toEqual(['Téléchargements', 'Extensions', 'Actualiser', 'Plus d’actions'])
  })

  it('is drawn again when the layout changes', () => {
    const same = { ...props, runtime }
    expect(sameToolbar({ ...same, layout: defaultToolbarLayout() }, { ...same, layout: defaultToolbarLayout() })).toBe(true)
    expect(sameToolbar({ ...same, layout: defaultToolbarLayout() }, { ...same, layout: { order: defaultToolbarLayout().order, hidden: ['link'] } })).toBe(false)
  })
})

describe('« Vider le cache du site et actualiser » in the bar', () => {
  const purge = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('.tb-purge')
  // Hidden as the bar comes (it is in « ⋯ »): these tests are about the button the person added.
  const PINNED: ToolbarLayout = { ...defaultToolbarLayout(), hidden: defaultToolbarLayout().hidden.filter((button) => button !== 'purge') }

  it('stands beside « Actualiser », is named, says what it keeps, and asks for the purge', () => {
    const root = bar(PINNED)
    const button = purge(root)!
    expect(button.previousElementSibling?.getAttribute('aria-label')).toBe('Actualiser')
    expect(button.getAttribute('aria-label')).toBe('Vider le cache du site et actualiser')
    expect(root.querySelector(`#${button.getAttribute('aria-describedby')}`)!.textContent).toBe('Garde vos cookies et vos identifiants')
    expect(button.dataset['tip']).toBe('Vider le cache du site et actualiser|Garde vos cookies et vos identifiants')
    const paths = [...button.querySelectorAll('path')].map((path) => path.getAttribute('d'))
    expect(paths).toEqual(iconShapes('cache-clear').map(({ props }) => props.d))
    act(() => void button.click())
    expect(holder.sent).toEqual([{ nav: 'purge' }])
  })

  it.each([['lucium://settings', 'Pas de cache pour les pages de Lucium'], ['file:///tmp/a.html', 'Pas de cache pour un fichier de ce Mac']])('is unavailable on %s, stays reachable and says why', (url, why) => {
    const root = (mounted = mount(createElement(Toolbar, { ...props, layout: PINNED, current: { ...tab, url } }))).container
    const button = purge(root)!
    expect(button.disabled).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.dataset['tip']).toContain(why)
    act(() => void button.click())
    expect(holder.sent).toEqual([])
  })

  it('shows the work in progress, ignores a press meanwhile, then says the cache is emptied', () => {
    const draw = (info: object) => createElement(Toolbar, { ...props, layout: PINNED, runtime: { ...runtime, tabs: { a: info as never } } })
    mounted = mount(draw({ cacheClearing: true }))
    const button = purge(mounted.container)!
    expect(button.classList.contains('clearing')).toBe(true)
    act(() => void button.click())
    expect(holder.sent).toEqual([])
    mounted.rerender(draw({ cacheCleared: 5 }))
    expect(mounted.container.querySelector('[role="status"]')!.textContent).toBe('Cache de a.example vidé, actualisation.')
  })

  it('says nothing of an erasure found done when the bar is drawn', () => {
    mounted = mount(createElement(Toolbar, { ...props, runtime: { ...runtime, tabs: { a: { cacheCleared: 5 } as never } } }))
    expect(mounted.container.querySelector('[role="status"]')!.textContent).toBe('')
  })

  it('can be hidden', () => {
    expect(purge(bar({ ...defaultToolbarLayout(), hidden: ['purge'] }))).toBeNull()
  })
})

describe('the eight buttons of board TB02', () => {
  const ALL: ToolbarLayout = { ...defaultToolbarLayout(), hidden: [] }
  const draw = (extra: Record<string, unknown> = {}, current: TabItem = tab): HTMLElement => {
    Object.assign(holder, { extra, layout: ALL })
    return (mounted = mount(createElement(Toolbar, { ...props, current, layout: ALL }))).container
  }
  const button = (root: HTMLElement, id: string) => root.querySelector<HTMLButtonElement>(`.tb-do-${id}`)!
  const press = (element: HTMLElement) => act(() => void element.click())
  const two = [tab, { ...tab, id: 'b' }]
  const why = (root: HTMLElement, id: string) => root.querySelector(`#tb-${id}-words`)?.textContent
  const on = (translation?: object) => ({ annotateEnabled: true, runtime: { tabs: { a: { pageLanguage: 'en', ...(translation ? { translation } : {}) } } }, state: { spaces: [], favorites: [], activeSpaceId: 's', activeTabBySpace: {}, tabs: two, splits: [], settings: { toolbarLayout: ALL, translateLocal: true, translateTarget: 'fr' } } })

  it('each runs the command of its menu entry', () => {
    const root = draw(on())
    for (const id of ['capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']) press(button(root, id))
    expect(holder.sent).toEqual([
      { menu: { kind: 'toolbar', id: 'capture', anchor: expect.anything() } },
      { overlay: { panel: 'downloads' } },
      { overlay: { panel: 'commandbar', mode: 'split', initial: '' } },
      { nav: 'reader' },
      { nav: 'float' },
      { overlay: { panel: 'translatepop', anchor: expect.anything() } },
      'annotate',
      'share'
    ])
  })

  it.each([
    ['capture', 'lucium://settings', {}, 'toolbar.indisponible-sur-cette-page'],
    ['capture', 'https://a.example/a', { onPdf: true }, 'toolbar.indisponible-sur-un-pdf'],
    ['annotate', 'https://a.example/a', { onPdf: true }, 'toolbar.indisponible-sur-un-pdf'],
    ['split', 'https://a.example/', { state: { spaces: [], favorites: [], activeSpaceId: 's', activeTabBySpace: {}, tabs: [tab], splits: [], settings: { toolbarLayout: ALL } } }, 'toolbar.une-seule-page'],
    ['reader', 'https://a.example/', { runtime: { tabs: { a: { noArticle: true } } } }, 'toolbar.pas-d-article'],
    ['reader', 'lucium://settings', {}, 'toolbar.indisponible-sur-cette-page'],
    ['floating', 'file:///tmp/a.html', {}, 'toolbar.indisponible-sur-cette-page'],
    ['translate', 'https://a.example/', { runtime: { tabs: { a: {} } } }, 'toolbar.deja-dans-votre-langue'],
    ['share', 'lucium://settings', {}, 'toolbar.indisponible-sur-cette-page']
  ] as const)('greys « %s » on %s, keeps it reachable, says why and does nothing', (id, url, extra, key) => {
    const root = draw({ ...on(), ...extra }, { ...tab, url })
    const found = button(root, id)
    expect([found.disabled, found.getAttribute('aria-disabled')]).toEqual([false, 'true'])
    expect(why(root, id)).toBe(t(key))
    press(found)
    expect(holder.sent).toEqual([])
  })

  it('lights what is on, and counts the downloads in progress', () => {
    const root = draw({ ...on({ state: 'translated', from: 'en', to: 'fr' }), annotating: true, downloads: [{ state: 'progressing' }, { state: 'progressing' }, { state: 'completed' }], runtime: { tabs: { a: { reader: true, translation: { state: 'translated', from: 'en', to: 'fr' } } } } })
    for (const id of ['reader', 'annotate']) expect(button(root, id).getAttribute('aria-pressed'), id).toBe('true')
    for (const id of ['reader', 'annotate', 'translate', 'downloads']) expect(button(root, id).classList.contains('tb-lit'), id).toBe(true)
    expect(button(root, 'downloads').getAttribute('aria-label')).toBe(t('toolbar.telechargements-en-cours.other', { count: '2' }))
    expect(button(root, 'translate').getAttribute('aria-label')).toBe(t('toolbar.traduite-en', { language: 'français' }))
  })

  it('draws no « Partager » without a system share menu, and no « Annoter » in a build without it', () => {
    const root = draw({ ...on(), platform: 'win32', annotateEnabled: undefined })
    expect(root.querySelector('.tb-do-share')).toBeNull()
    expect(root.querySelector('.tb-do-annotate')).toBeNull()
  })
})

describe('the sheet', () => {
  const sheet = (): HTMLElement => (mounted = mount(createElement(ToolbarSheet))).container
  const click = (element: Element) => act(() => void element.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  const sentLayout = () => (holder.sent.at(-1) as { patch: { toolbarLayout: ToolbarLayout } }).patch.toolbarLayout

  const chips = (root: HTMLElement, label: string) => [...root.querySelectorAll<HTMLElement>(`[aria-labelledby="${label}"] .tbs-chip`)]
  const chip = (root: HTMLElement, slot: string) => root.querySelector<HTMLButtonElement>(`[aria-labelledby="tbs-bar"] button[data-slot="${slot}"]`)!
  const press = (element: Element, key: string, altKey = false) => act(() => void element.dispatchEvent(new KeyboardEvent('keydown', { key, altKey, bubbles: true, cancelable: true })))
  const said = (root: HTMLElement) => root.querySelector('[role="status"]')!.textContent

  it('draws each button once: in the bar, or in what can be added', () => {
    const root = sheet()
    const bar = chips(root, 'tbs-bar').map((c) => c.textContent)
    const offered = chips(root, 'tbs-palette').map((c) => c.textContent)
    expect(bar).toContain('Actualiser')
    expect(offered).toContain('Lecture')
    expect(offered.filter((name) => bar.includes(name))).toEqual([])
    expect(root.querySelector('ol')).toBeNull()
    expect(root.textContent).not.toContain('(dans la barre)')
  })

  it('keeps the buttons of a fixed place as boxes', () => {
    const boxes = [...sheet().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
    expect(boxes.map((box) => box.parentElement!.textContent)).toEqual(['Barre latérale (quand elle est masquée)', 'Infos et protection du site', 'Ajouter aux favoris', 'Copier l’adresse'])
  })

  it('moves the chosen button with ⌥↓ and ⌥↑, says where it went, and keeps the focus on it', () => {
    const root = sheet()
    chip(root, 'reload').focus()
    press(chip(root, 'reload'), 'ArrowDown', true)
    expect(sentLayout().order.indexOf('reload')).toBe(4)
    expect(said(root)).toContain('Position')
    holder.layout = sentLayout()
    mounted!.rerender(createElement(ToolbarSheet))
    expect(document.activeElement).toBe(chip(root, 'reload'))
    press(chip(root, 'reload'), 'ArrowUp', true)
    expect(sentLayout().order.indexOf('reload')).toBe(2)
    holder.layout = sentLayout()
    // The focus is lost on purpose: only the sheet can give it back.
    chip(root, 'reload').blur()
    mounted!.rerender(createElement(ToolbarSheet))
    expect(document.activeElement).toBe(chip(root, 'reload'))
  })

  it('removes the chosen button with Backspace, says so, and gives the focus to its neighbour', () => {
    const root = sheet()
    press(chip(root, 'reload'), 'Backspace')
    expect(sentLayout().hidden).toContain('reload')
    expect(said(root)).toContain('retiré de la barre')
    holder.layout = sentLayout()
    mounted!.rerender(createElement(ToolbarSheet))
    expect(document.activeElement).toBe(chip(root, 'extensions'))
  })

  it('tells the keys to whoever reaches a button', () => {
    const root = sheet()
    const id = chip(root, 'reload').getAttribute('aria-describedby')!
    expect(root.querySelector(`#${id}`)!.textContent).toBe(t('toolbar-layout.keys'))
  })

  it('puts the default buttons back', () => {
    holder.layout = { order: ['nav', 'address', 'reload', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'], hidden: ['link'] }
    const root = sheet()
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Remettre les boutons par défaut')!)
    expect(sentLayout()).toEqual(defaultToolbarLayout())
  })
})
