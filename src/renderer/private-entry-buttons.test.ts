// The two one-click private entries of the sidebar's footer, drawn with the real component (no window): « Nouvelle fenêtre privée » and « Nouvel onglet privé ».

import { createElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { RuntimeState, SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { elementsOf } from './render.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as string[] }))
vi.mock('./api', () => ({
  api: () => new Proxy({}, { get: (_target, name) => () => void holder.asked.push(String(name)) }),
  useSnapshot: () => holder.snapshot
}))

import { Sidebar } from './Sidebar'
import { SidebarUiContext, type SidebarUi } from './SidebarRows'

const noop = (): void => undefined
const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
const underUi = (probe: ReactElement): ReactElement => createElement(SidebarUiContext.Provider, { value: ui }, probe)
const runtime: RuntimeState = { tabs: {}, canGoBack: false, canGoForward: false }

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
  holder.asked = []
})
afterEach(() => vi.unstubAllGlobals())

function footerButton(className: string, options: { privateWindow?: boolean; privateTabs?: boolean } = {}) {
  const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
  const state: SidebarState = reduce(createInitialState(ctx), { type: 'settings/update', patch: { privateTabs: options.privateTabs !== false } }, ctx)
  const snapshot = { state, runtime, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: options.privateWindow === true } as unknown as UiSnapshot
  return elementsOf(createElement(Sidebar, { snapshot, space: state.spaces[0]! }), undefined, underUi).find((element) => element.type === 'button' && new RegExp(`\\b${className}\\b`).test(String(element.props['className'])))
}

describe('the private entries of the footer', () => {
  it('draws both buttons in a normal window, each with a name for a reader of the screen', () => {
    expect(String(footerButton('footer-private-window')?.props['aria-label'])).toContain(t('menu.nouvelle-fenetre-privee'))
    expect(String(footerButton('footer-private-tab')?.props['aria-label'])).toContain(t('menu.nouvel-onglet-prive'))
  })

  it('is a real button of the footer (32 px, reachable by keyboard), not a div with a click', () => {
    expect(footerButton('footer-private-window')?.props['className']).toMatch(/\bfooter-side\b/)
    expect(footerButton('footer-private-window')?.props['tabIndex']).toBeUndefined()
  })

  it('asks for a private window, and for a private tab, on a click', () => {
    ;(footerButton('footer-private-window')?.props['onClick'] as () => void)()
    ;(footerButton('footer-private-tab')?.props['onClick'] as () => void)()
    expect(holder.asked).toEqual(['newPrivateWindow', 'newPrivateTab'])
  })

  it('draws no window button in a private window, and no tab button either', () => {
    expect(footerButton('footer-private-window', { privateWindow: true })).toBeUndefined()
    expect(footerButton('footer-private-tab', { privateWindow: true })).toBeUndefined()
  })

  it('draws no tab button while private tabs are switched off, and still the window one', () => {
    expect(footerButton('footer-private-tab', { privateTabs: false })).toBeUndefined()
    expect(footerButton('footer-private-window', { privateTabs: false })).toBeDefined()
  })

  it('names the buttons in English and in Spanish too', () => {
    setLanguage('en')
    expect(String(footerButton('footer-private-window')?.props['aria-label'])).toContain('New Private Window')
    setLanguage('es')
    expect(String(footerButton('footer-private-tab')?.props['aria-label'])).toContain('Nueva pestaña privada')
  })
})
