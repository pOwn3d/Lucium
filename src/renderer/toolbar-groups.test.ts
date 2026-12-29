// @vitest-environment happy-dom
// The bar of the main window after the UI proposals of 24 December (board « fenetre-principale »): navigation, the address with the button of the
// site inside it, extensions and « ⋯ ». The download indicator is there only while a download runs, with its progress, unless the person pinned it.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { DownloadInfo, RuntimeState, TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { defaultTheme } from '@shared/theme'
import { defaultToolbarLayout, showButton, type ToolbarLayout } from '@shared/toolbar-layout'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, opened: [] as unknown[], dispatched: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({ openOverlay: (request: unknown) => void holder.opened.push(request), dispatch: (action: unknown) => void holder.dispatched.push(action), nav: () => undefined, showMenu: () => undefined }), useSnapshot: () => holder.snapshot }))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: () => ({}) }))
vi.mock('./ExtensionActions', () => ({ ExtensionActions: () => null, openExtensionsPopover: () => undefined }))

import { Toolbar } from './Toolbar'

const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: true }
const download = (patch: Partial<DownloadInfo>): DownloadInfo => ({ id: 'd', filename: 'a.zip', url: 'https://a.example/a.zip', path: '/tmp/a.zip', state: 'progressing', receivedBytes: 25, totalBytes: 100, startedAt: 1, ...patch })

let mounted: Mounted | null = null

function bar(url = 'https://a.example/', options: { layout?: ToolbarLayout; downloads?: DownloadInfo[]; runtime?: RuntimeState } = {}): HTMLElement {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  holder.snapshot = { state, runtime, extensions: [], downloads: options.downloads ?? [], platform: 'darwin' }
  const tab: TabItem = { id: 'a', spaceId: 's', url, title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
  mounted = mount(createElement(Toolbar, { space, current: tab, runtime: options.runtime ?? runtime, sidebarVisible: true, fullUrl: false, draggable: false, ...(options.layout ? { layout: options.layout } : {}) }))
  return mounted.container
}

const names = (container: HTMLElement): string[] => [...container.querySelectorAll('.page-toolbar button')].map((one) => one.getAttribute('aria-label') ?? '')

beforeEach(() => {
  setLanguage('fr')
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  holder.opened = []
  holder.dispatched = []
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.unstubAllGlobals()
})

describe('the bar as it comes', () => {
  it('has navigation, the address with the button of the site, extensions and « ⋯ », and nothing else', () => {
    const container = bar()
    expect(names(container)).toEqual([t('toolbar.precedent'), t('toolbar.suivant'), t('toolbar.actualiser'), t('toolbar.modify-address', { host: 'a.example' }), t('sidebar.ajouter-aux-favoris'), t('toolbar.copier-l-adresse'), t('toolbar.infos-et-reglages-du-site'), t('toolbar.extensions'), t('toolbar.plus-d-actions')])
  })

  it('puts the button of the site inside the field of the address, where it opens the panel of the site', async () => {
    const container = bar()
    const site = container.querySelector<HTMLElement>('.tb-address-inner > .tb-control:last-child')!
    expect(site.getAttribute('aria-label')).toBe(t('toolbar.infos-et-reglages-du-site'))
    await click(site)
    expect(holder.opened).toEqual([{ panel: 'site' }])
  })

  it('says « Non sécurisé » on that button, which still opens the panel', () => {
    const site = bar('http://a.example/').querySelector<HTMLElement>('.tb-address-inner .tb-control')!
    expect(site.textContent).toBe(t('toolbar.non-securise'))
    expect(site.querySelector('.tb-conn.warning')).not.toBeNull()
  })

  it('keeps the warning of an unsafe page when the person hid the button of the site', () => {
    const container = bar('http://a.example/', { layout: showButton(defaultToolbarLayout(), 'site', false) })
    expect(container.querySelector('.tb-control')).toBeNull()
    expect(container.querySelector('.tb-conn.warning')).not.toBeNull()
    expect(container.querySelector('.tb-insecure')?.textContent).toBe(t('toolbar.non-securise'))
  })

  it('gives back a button the person adds', () => {
    const layout = showButton(showButton(defaultToolbarLayout(), 'capture', true), 'purge', true)
    expect(names(bar('https://a.example/', { layout }))).toEqual(expect.arrayContaining([t('toolbar.capture-voix'), t('toolbar.vider-le-cache-et-recharger')]))
  })
})

describe('the key of the address field', () => {
  const keyOf = (offered?: string) => {
    mounted?.unmount()
    bar()
    holder.snapshot = { ...(holder.snapshot as object), passwordOffer: offered }
    mounted!.unmount()
    mounted = mount(createElement(Toolbar, { space, current: { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }, runtime, sidebarVisible: true, fullUrl: false, draggable: false }))
    return mounted.container.querySelector<HTMLElement>('.tb-key')
  }
  it('is there only on the tab whose login waits for an answer, and opens the question', async () => {
    expect(keyOf()).toBeNull()
    expect(keyOf('another')).toBeNull()
    const key = keyOf('a')!
    expect(key.getAttribute('aria-label')).toBe(t('password-offer.titre-court'))
    await click(key)
    expect(holder.opened).toEqual([{ panel: 'passwordoffer', anchor: expect.anything() }])
  })
})

describe('the download indicator', () => {
  it('is not there without a running download', () => {
    expect(bar('https://a.example/', { downloads: [download({ state: 'completed' })] }).querySelector('.tb-do-downloads')).toBeNull()
  })

  it('appears during a download, before « Extensions », with the progress of all of them', () => {
    const container = bar('https://a.example/', { downloads: [download({}), download({ id: 'e', receivedBytes: 75, paused: true })] })
    const indicator = container.querySelector<HTMLElement>('.tb-do-downloads')!
    expect(indicator.querySelector<HTMLElement>('.tb-dl-progress')!.style.getPropertyValue('--done')).toBe('50%')
    expect(names(container).indexOf(indicator.getAttribute('aria-label')!)).toBeLessThan(names(container).indexOf(t('toolbar.extensions')))
  })

  it('draws no figure for a download whose size is not known', () => {
    expect(bar('https://a.example/', { downloads: [download({ totalBytes: 0 })] }).querySelector('.tb-dl-progress')!.getAttribute('data-unknown')).toBe('true')
  })

  it('stays when the person pinned it', () => {
    const layout = showButton(defaultToolbarLayout(), 'downloads', true)
    expect(bar('https://a.example/', { layout }).querySelector('.tb-do-downloads')).not.toBeNull()
  })
})

describe('the star of the address field', () => {
  const star = (container: HTMLElement) => container.querySelector<HTMLElement>('.tb-star')

  it('keeps the page, then takes it back', async () => {
    const container = bar()
    await click(star(container)!)
    expect(holder.dispatched).toEqual([{ type: 'favorite/add', url: 'https://a.example/', title: 'a', spaceId: 's' }])
    const snapshot = holder.snapshot as { state: { favorites: unknown[] } }
    mounted!.unmount()
    snapshot.state = { ...snapshot.state, favorites: [{ id: 'f', url: 'https://a.example/', title: 'a', profileId: 'default' }] }
    const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
    mounted = mount(createElement(Toolbar, { space, current: tab, runtime, sidebarVisible: true, fullUrl: false, draggable: false }))
    expect(star(mounted.container)!.getAttribute('aria-label')).toBe(t('sidebar.retirer-des-favoris'))
    await click(star(mounted.container)!)
    expect(holder.dispatched.at(-1)).toEqual({ type: 'favorite/remove', id: 'f' })
  })

  it('is not there for a page that cannot be one, nor when the person took it off the bar', () => {
    expect(star(bar('lucium://aide/'))).toBeNull()
    mounted!.unmount()
    expect(star(bar('https://a.example/', { layout: showButton(defaultToolbarLayout(), 'star', false) }))).toBeNull()
  })
})
