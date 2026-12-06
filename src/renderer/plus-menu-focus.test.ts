// The menu of the « + »: the row the arrows choose is the one a screen reader must read. The choice is a real focus (the chosen row is the one
// tab stop of the menu, the others are out of the tab order), not a class alone.

import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import plusMenuCss from './plus-menu.css?raw'
import { setLanguage, t } from '@shared/i18n'
import { elementsOf } from './render.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as string[] }))
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: (_target, name) => () => void holder.asked.push(String(name)) }), useSnapshot: () => holder.snapshot }))

import { PlusMenu } from './PlusMenu'

/** The rows of the menu as drawn: their entry, whether they are chosen, and their place in the tab order. */
function rows(url: string, locked = false): Array<{ entry: string; selected: boolean; tabIndex: string | null; disabled: boolean; title: string | null }> {
  const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url, spaceId: state.spaces[0]!.id }, ctx)
  const lock = { active: true, appLocked: false, lockedSpaces: [state.activeSpaceId], guardedSpaces: [state.activeSpaceId], touchId: false, retryInMs: 0 }
  holder.snapshot = { state, ...(locked ? { lock } : {}) }
  const markup = renderToStaticMarkup(createElement(PlusMenu, { anchor: { x: 300, y: 700, width: 30, height: 30 } as never }))
  return [...markup.matchAll(/<button\b([^>]*)>/g)].map(([, attrs]) => ({
    entry: /data-entry="([^"]*)"/.exec(attrs!)?.[1] ?? '',
    selected: /class="[^"]*\bselected\b/.test(attrs!),
    tabIndex: /tabindex="([^"]*)"/.exec(attrs!)?.[1] ?? null,
    disabled: /aria-disabled="true"/.test(attrs!),
    title: /title="([^"]*)"/.exec(attrs!)?.[1] ?? null
  }))
}

beforeEach(() => vi.stubGlobal('window', { innerHeight: 800, innerWidth: 1200, addEventListener: () => undefined, removeEventListener: () => undefined }))
afterEach(() => vi.unstubAllGlobals())

describe('the menu of the « + »', () => {
  it('has one tab stop, the chosen row; the other rows are reached with the arrows', () => {
    const drawn = rows('https://exemple.fr/')
    expect(drawn.length).toBeGreaterThan(1)
    expect(drawn.filter((row) => row.selected)).toHaveLength(1)
    for (const row of drawn) expect(row.tabIndex, row.entry).toBe(row.selected ? '0' : '-1')
  })

  it('never makes a greyed row the tab stop', () => {
    // A page with no site (about:blank): the rows that need one are greyed.
    const drawn = rows('about:blank')
    expect(drawn.some((row) => row.disabled)).toBe(true)
    for (const row of drawn.filter((one) => one.disabled)) expect(row.tabIndex, row.entry).toBe('-1')
    expect(drawn.filter((row) => row.tabIndex === '0')).toHaveLength(1)
  })

  it('greys out « Nouveau dossier » while the space on screen is locked, and says why under the pointer', () => {
    const folder = (drawn: ReturnType<typeof rows>) => drawn.find((row) => row.entry === 'folder')!
    expect(folder(rows('https://exemple.fr/'))).toMatchObject({ disabled: false, title: null })
    expect(folder(rows('https://exemple.fr/', true))).toMatchObject({ disabled: true, title: t('lock.deverrouillez-l-espace-d-abord'), tabIndex: '-1' })
    // A new space lands in no space: the lock of the one on screen leaves it alone.
    expect(rows('https://exemple.fr/', true).find((row) => row.entry === 'space')).toMatchObject({ disabled: false, title: null })
  })

  it('shows the ring of the focus on the row the keyboard reached', () => {
    expect(plusMenuCss.replace(/\/\*[\s\S]*?\*\//g, '')).toMatch(/\.plus-row:focus-visible\s*\{[^}]*outline:\s*var\(--focus-width\) solid var\(--focus\)/)
  })

  describe('the private rows', () => {
    const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
    const drawn = (options: { privateWindow?: boolean; privateTabs?: boolean } = {}) => {
      const state = reduce(createInitialState(ctx), { type: 'settings/update', patch: { privateTabs: options.privateTabs !== false } }, ctx)
      holder.snapshot = { state, private: options.privateWindow === true }
      return elementsOf(createElement(PlusMenu, { anchor: { x: 300, y: 700, width: 30, height: 30 } as never }) as ReactElement)
    }
    const row = (entry: string, options?: Parameters<typeof drawn>[0]) => drawn(options).find((el) => el.props['data-entry'] === entry)

    it('are menu rows named by their text, in French, English and Spanish', () => {
      expect(row('privateWindow')?.props['role']).toBe('menuitem')
      expect(JSON.stringify(row('privateWindow')?.props['children'])).toContain('Nouvelle fenêtre privée')
      setLanguage('en')
      expect(JSON.stringify(row('privateTab')?.props['children'])).toContain('New Private Tab')
      setLanguage('es')
      expect(JSON.stringify(row('privateTab')?.props['children'])).toContain('Nueva pestaña privada')
      setLanguage('fr')
    })

    it('ask for a private window and for a private tab, closing the card first', () => {
      holder.asked = []
      ;(row('privateWindow')?.props['onClick'] as () => void)()
      ;(row('privateTab')?.props['onClick'] as () => void)()
      expect(holder.asked).toEqual(['closeOverlay', 'newPrivateWindow', 'closeOverlay', 'newPrivateTab'])
    })

    it('are not drawn in a private window, nor the tab one while private tabs are off', () => {
      expect(row('privateWindow', { privateWindow: true })).toBeUndefined()
      expect(row('privateTab', { privateWindow: true })).toBeUndefined()
      expect(row('privateTab', { privateTabs: false })).toBeUndefined()
      expect(row('privateWindow', { privateTabs: false })).toBeDefined()
    })

    it('keep the card inside a 200 px sidebar: its width is bounded by the room left of the button', () => {
      const css = plusMenuCss.replace(/\/\*[\s\S]*?\*\//g, '')
      expect(css).toMatch(/\.plus-menu\s*\{[^}]*max-width:\s*var\(--plus-room/)
      expect(css).toMatch(/\.plus-menu\s*\{[^}]*min-width:\s*min\(209px,\s*var\(--plus-room/)
      const markup = renderToStaticMarkup(createElement(PlusMenu, { anchor: { x: 160, y: 700, width: 32, height: 32 } as never }))
      expect(markup).toContain('--plus-room:183px')
      expect(markup).toMatch(/class="plus-menu narrow"/)
      // Wide enough (the default 323 px sidebar): the shortcuts stay.
      expect(renderToStaticMarkup(createElement(PlusMenu, { anchor: { x: 283, y: 700, width: 32, height: 32 } as never }))).toMatch(/class="plus-menu "/)
      expect(css).toMatch(/\.plus-menu\.narrow \.plus-key\s*\{\s*display:\s*none/)
      expect(css).toMatch(/\.plus-menu\.narrow \.plus-label\s*\{[^}]*white-space:\s*normal/)
    })
  })
})
