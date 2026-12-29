// The lock screen (LockScreen.tsx, design handoff § 12.1) drawn with no window: the tile and the words of the card, the way in (Touch ID as the main
// action where there is one, the phrase otherwise), and the sheet that carries no colour of its own.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { redactForLock } from '@shared/lock'
import { createInitialState, reduce } from '@shared/sidebar'
import lockCss from './lock.css?raw'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => null }))

import { LockScreen } from './LockScreen'

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) })
  setLanguage('fr')
})
afterEach(() => {
  vi.unstubAllGlobals()
  setLanguage('fr')
})

function screen(options: { touchId: boolean; spaces: number; kind?: 'app' | 'space' }): string {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state = createInitialState(ctx)
  for (let i = 1; i < options.spaces; i++) state = reduce(state, { type: 'space/create', name: `Autre ${i}`, emoji: '🏡', hue: 100 }, ctx)
  state = { ...state, activeSpaceId: state.spaces[0]!.id }
  // The state as the main process sends it while the application is locked (browser.ts): the names of the spaces are replaced.
  if ((options.kind ?? 'app') === 'app') state = redactForLock(state, { appLocked: true, lockedSpaces: [] })
  const snapshot = { state, runtime: { tabs: {} }, extensions: [], platform: 'darwin', lock: { active: true, appLocked: true, lockedSpaces: [], guardedSpaces: [], touchId: options.touchId, retryInMs: 0 } } as unknown as UiSnapshot
  return renderToStaticMarkup(createElement(LockScreen, { snapshot, kind: options.kind ?? 'app', systemDark: false }))
}

describe('the lock screen', () => {
  it('has a tile with the lock, the title, and says what the phrase opens', () => {
    const markup = screen({ touchId: false, spaces: 3 })
    expect(markup).toContain('class="lock-tile"')
    expect(markup).toContain('>Lucium est verrouillé</h1>')
    expect(markup).toContain('lock-sub">Saisissez le code de verrouillage pour afficher vos onglets.</p>')
    expect(markup).toMatch(/aria-label="Lucium est verrouillé"/)
  })

  it('names no space: the locked application only knows them under a placeholder, which is no name to show (« Espace « Verrouillé » »)', () => {
    for (const spaces of [1, 2, 3]) {
      const markup = screen({ touchId: false, spaces })
      expect(markup).not.toContain('Espace «')
      expect(markup).not.toContain('Autre 1')
    }
  })

  it('says under the card, in the words of the Settings, that the files are not encrypted (mock-up W07), with and without Touch ID', () => {
    for (const touchId of [true, false]) expect(screen({ touchId, spaces: 1 })).toContain(`<p class="lock-note">${t('lock-settings.avertissement-fichiers')}</p>`)
  })

  it('makes Touch ID the main action where the Mac has it, the phrase becoming the other way in', () => {
    const markup = screen({ touchId: true, spaces: 1 })
    expect(markup).toMatch(/<button type="button" class="lu lu-btn primary large lock-button" data-touch-id=""[^>]*><span class="lu-icon"[\s\S]*?Déverrouiller avec Touch ID<\/button>/)
    expect(markup).toContain('>ou saisir le code de verrouillage</label>')
    // The button of the phrase is then the second one.
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn secondary lock-button"/)
  })

  it('makes the phrase the way in without Touch ID: the field keeps its name for screen readers and the button is the main one', () => {
    const markup = screen({ touchId: false, spaces: 1 })
    expect(markup).not.toContain('data-touch-id')
    expect(markup).toMatch(/<label for="[^"]+" class="lu-sr">Code de verrouillage<\/label>/)
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn primary large lock-button"/)
  })

  it('is written in the language of the interface', () => {
    setLanguage('en')
    const markup = screen({ touchId: true, spaces: 3 })
    expect(markup).toContain('>Lucium is locked</h1>')
    // The line under the title says what the phrase opens, as in French, and names no space (de56921c).
    expect(markup).toContain('lock-sub">Enter the lock code to show your tabs.</p>')
    expect(markup).not.toContain('Autre 1')
    expect(markup).toContain('Unlock with Touch ID')
  })
})

describe('the appearance of the locked application', () => {
  it.each([
    ['dark', false],
    ['light', true]
  ] as const)('is the one its space forces (%s), whatever the system says (dark: %s)', (appearance, systemDark) => {
    let n = 0
    const state = createInitialState({ now: 1, newId: () => `id${++n}` })
    const space = state.spaces[0]!
    const forced = { ...state, spaces: [{ ...space, theme: { ...space.theme, appearance } }] }
    const snapshot = { state: forced, lock: { active: true, appLocked: true, touchId: false, retryInMs: 0 } } as unknown as UiSnapshot
    expect(renderToStaticMarkup(createElement(LockScreen, { snapshot, kind: 'app', systemDark }))).toContain(`class="lu shell ${appearance} lock-app"`)
  })
})

describe('the sheet of the lock screen', () => {
  it('shakes a refused phrase twice, and not when the animations are reduced', () => {
    expect(lockCss).toMatch(/\.lock-field\.shake \{ animation: lock-shake [^;]*\b2;/)
    expect(lockCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.lock-field\.shake \{ animation: none; \} \}/)
    expect(lockCss).toMatch(/:root\[data-motion='reduce'\] \.lock-field\.shake \{ animation: none; \}/)
  })

  it('is a card of 320 px at 88 % of the surface over a blur of 20 px, opaque when the transparency is reduced', () => {
    expect(lockCss).toMatch(/width: 320px/)
    expect(lockCss).toContain('color-mix(in srgb, var(--surface) 88%, transparent)')
    expect(lockCss).toContain('blur(20px)')
    expect(lockCss).toMatch(/prefers-reduced-transparency: reduce\) \{ \.lock-card \{ background: var\(--surface\)/)
    expect(lockCss).toMatch(/data-transparency='reduce'\] \.lock-card \{ background: var\(--surface\)/)
  })
})

describe('a forgotten phrase', () => {
  it('has a way out named on the screen, with the file to delete, with and without Touch ID', () => {
    for (const touchId of [true, false]) {
      const markup = screen({ touchId, spaces: 1 })
      expect(markup).toContain(t('lock-screen.phrase-oubliee'))
      expect(markup).toContain('~/Library/Application Support/Lucium/lock.json')
    }
  })
})
