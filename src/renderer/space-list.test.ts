// The list of the spaces that the name of the space opens (spec § 5.5): one row per space with its colour, its name, its shortcut and a check on the one on
// screen, then « Nouvel espace… » and « Gérer les espaces… ». Drawn with no window, from a state with three spaces. Written with the change, not run by it.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import spaceMenuCss from './space-menu.css?raw'

const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
const run = (state: ReturnType<typeof createInitialState>, ...actions: Action[]) => actions.reduce((s, a) => reduce(s, a, ctx), state)
const first = createInitialState(ctx)
const state = run(first, { type: 'space/create', name: 'Travail', emoji: '💼', hue: 200 }, { type: 'space/create', name: 'Lecture', emoji: '📚', hue: 20 }, { type: 'space/select', id: first.spaces[0]!.id })
const snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, platform: 'darwin' } as unknown as UiSnapshot
// The mock is hoisted above this file: it reads the snapshot when the component asks, not when it is built.
;(globalThis as Record<string, unknown>)['spaceListSnapshot'] = snapshot

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => (globalThis as Record<string, unknown>)['spaceListSnapshot'] }))

import { SpaceList } from './SpaceList'

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, innerHeight: 800, lucium: {} })
  setLanguage('fr')
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

const list = (anchor = { x: 8, y: 724, width: 200, height: 32 }): string => renderToStaticMarkup(createElement(SpaceList, { anchor }))

describe('the list of the spaces', () => {
  it('has a row per space, in the order of the sidebar, a check on the one on screen and nothing else checked', () => {
    const markup = list()
    expect(markup.match(/role="menuitemradio"/g)).toHaveLength(3)
    for (const name of state.spaces.map((space) => space.name)) expect(markup, name).toContain(`<span class="sm-label">${name}</span>`)
    expect(markup.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(markup).toMatch(new RegExp(`aria-checked="true" class="sm-row" data-space="${state.activeSpaceId}"`))
    expect(markup.match(/class="sl-check"[^>]*><span class="lu-icon"/g)).toHaveLength(1)
  })

  it('gives each space a dot of its own colour and its shortcut', () => {
    const markup = list()
    expect(markup.match(/class="sl-dot tk-hue"/g)).toHaveLength(3)
    expect(markup.match(/class="sl-dot tk-hue" style="--hue:\d+/g)).toHaveLength(3)
    // ⌃1, ⌃2, ⌃3 (the commands « Aller à l’espace n »).
    for (const key of ['⌃1', '⌃2', '⌃3']) expect(markup, key).toContain(`<kbd class="sm-key">${key}</kbd>`)
  })

  it('shows the icon of each space (emoji, letters or picture) 16 px before its name, and keeps the colour dot', () => {
    const markup = list()
    expect(markup.match(/class="sl-icon"/g)).toHaveLength(3)
    for (const space of state.spaces) expect(markup, space.name).toContain(`<span class="sl-icon" aria-hidden="true">${space.emoji}</span><span class="sm-label">${space.name}</span>`)
    // The dot follows the name and still carries the colour.
    expect(markup.match(/<\/span><span class="sl-dot tk-hue"/g)).toHaveLength(3)
    expect(spaceMenuCss).toMatch(/\.sl-icon \{[^}]*width: 16px; height: 16px/)
  })

  it('draws the coloured letters of a space in its row, and keeps the dot alone for a space with no icon', () => {
    const lettered = { ...state, spaces: [{ ...state.spaces[0]!, iconKind: 'letter' as const, iconLetter: 'AB', iconColor: '#2255aa' }, { ...state.spaces[1]!, emoji: '' }, state.spaces[2]!] }
    ;(globalThis as Record<string, unknown>)['spaceListSnapshot'] = { ...snapshot, state: lettered }
    const markup = list()
    ;(globalThis as Record<string, unknown>)['spaceListSnapshot'] = snapshot
    expect(markup).toContain('class="space-letter list"')
    expect(markup.match(/class="sl-icon"/g)).toHaveLength(2)
    // The space with no emoji has its dot before its name.
    expect(markup).toMatch(/<span class="sl-dot tk-hue"[^>]*><\/span><span class="sm-label">Travail/)
    expect(markup.match(/class="sl-dot tk-hue"/g)).toHaveLength(3)
  })

  it('ends with « Nouvel espace… » and « Gérer les espaces… », after a separator', () => {
    const markup = list()
    const separator = markup.indexOf('role="separator"')
    expect(separator).toBeGreaterThan(markup.indexOf('data-space='))
    expect(markup.indexOf(t('sidebar.bottom.list-new'))).toBeGreaterThan(separator)
    expect(markup.indexOf(t('sidebar.bottom.list-manage'))).toBeGreaterThan(markup.indexOf(t('sidebar.bottom.list-new')))
    expect(t('sidebar.bottom.list-new')).toBe('Nouvel espace…')
    expect(t('sidebar.bottom.list-manage')).toBe('Gérer les espaces…')
  })

  it('opens above the button, from the foot of the window, and is named for a screen reader', () => {
    const markup = list()
    expect(markup).toContain('role="menu"')
    expect(markup).toContain(`aria-label="${t('menu.espaces')}"`)
    // The button is 724 px down a window of 800: the card rests 800 - 724 + 6 = 82 px above its foot, its left edge on the button's.
    expect(markup).toMatch(/style="[^"]*left:8px[^"]*bottom:82px/)
  })

  it('reads the names in the language of the interface', () => {
    setLanguage('en')
    const markup = list()
    expect(markup).toContain('New space…')
    expect(markup).toContain('Manage spaces…')
  })

  it('draws the dot and the check with tokens only: no colour written in the sheet', () => {
    const dot = /body\.overlay \.sl-dot \{([^}]*)\}/.exec(spaceMenuCss)?.[1] ?? ''
    expect(dot).toContain('background: var(--accent)')
    expect(spaceMenuCss.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })
})
