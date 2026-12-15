// The row of the system-wide shortcut of the mini window says what the system answered: it opens a mini window, another application owns the keys,
// or the command has none. Drawn with no window.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { helpOf } from './settings-parts'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => Promise.resolve(undefined) }), useSnapshot: () => null }))

import { LittleShortcutRow } from './LinksSettings'

let n = 0
const state = createInitialState({ now: 1, newId: () => `id${++n}` })

function draw(extra: Partial<UiSnapshot>, keyBindings: Record<string, string> = {}): string {
  const snapshot = { state: { ...state, settings: { ...state.settings, littleArcShortcut: true, keyBindings } }, platform: 'linux', ...extra } as UiSnapshot
  return renderToStaticMarkup(createElement(LittleShortcutRow, { snapshot, update: () => undefined }))
}

afterEach(() => setLanguage('fr'))

describe.each(['fr', 'en', 'es'] as const)('the row of the shortcut of the mini window, in %s', (language) => {
  const text = (key: Parameters<typeof t>[0]): string => renderToStaticMarkup(createElement('i', null, t(key, { shortcut: 'Ctrl+Alt+N' }))).slice(3, -4)
  // A long help is cut where the row draws it (settings-parts.tsx helpOf): its first sentence in the line, the rest behind the « i ». Both are read.
  const pieces = (key: Parameters<typeof t>[0]): string[] => {
    const help = helpOf(t(key, { shortcut: 'Ctrl+Alt+N' }), undefined)
    return [help.hint ?? '', ...(help.more === undefined ? [] : [help.more].flat())].map((piece) => renderToStaticMarkup(createElement('i', null, piece)).slice(3, -4))
  }
  const shows = (html: string, key: Parameters<typeof t>[0]): void => pieces(key).forEach((piece) => expect(html).toContain(piece))
  const hides = (html: string, key: Parameters<typeof t>[0]): void => expect(html).not.toContain(pieces(key)[0])

  it('says another application owns the keys, and leaves the setting on', () => {
    setLanguage(language)
    const html = draw({ littleShortcutTaken: true })
    shows(html, 'settings.little-shortcut-taken')
    hides(html, 'settings.little-shortcut-on')
    expect(html).toContain('checked=""')
  })

  it('says the shortcut opens a mini window when the system granted it', () => {
    setLanguage(language)
    shows(draw({}), 'settings.little-shortcut-on')
    hides(draw({}), 'settings.little-shortcut-taken')
  })

  it('says the command has no shortcut when it has none', () => {
    setLanguage(language)
    expect(draw({ littleShortcutTaken: true }, { newLittleArc: '' })).toContain(text('settings.la-commande-nouvelle-mini-fenetre-n-a-pas-de-raccourci'))
  })

  it('adds the Wayland caution under a shortcut that is held, and nowhere else', () => {
    setLanguage(language)
    expect(draw({ globalShortcutUncertain: true })).toContain(text('settings.shortcut-wayland'))
    expect(draw({ globalShortcutUncertain: true, littleShortcutTaken: true })).not.toContain(text('settings.shortcut-wayland'))
    expect(draw({ platform: 'darwin' })).not.toContain(text('settings.shortcut-wayland'))
  })
})
