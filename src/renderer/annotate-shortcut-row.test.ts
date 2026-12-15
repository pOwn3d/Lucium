// The row of ⌥⌘M from any application says what the system answered: it annotates the page, or the keys were refused. Drawn with no window.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { helpOf } from './settings-parts'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => Promise.resolve(undefined) }), useSnapshot: () => null }))

import { AnnotateShortcutRow } from './LinksSettings'

let n = 0
const state = createInitialState({ now: 1, newId: () => `id${++n}` })

function draw(extra: Partial<UiSnapshot>): string {
  const snapshot = { state: { ...state, settings: { ...state.settings, annotateGlobalShortcut: true } }, platform: 'linux', ...extra } as UiSnapshot
  return renderToStaticMarkup(createElement(AnnotateShortcutRow, { snapshot, update: () => undefined }))
}

afterEach(() => setLanguage('fr'))

describe.each(['fr', 'en', 'es'] as const)('the row of ⌥⌘M from any application, in %s', (language) => {
  const text = (key: Parameters<typeof t>[0]): string => renderToStaticMarkup(createElement('i', null, t(key))).slice(3, -4)
  // A long help is cut where the row draws it (settings-parts.tsx helpOf): its first sentence in the line, the rest behind the « i ». Both are read.
  const pieces = (key: Parameters<typeof t>[0]): string[] => {
    const help = helpOf(t(key), undefined)
    return [help.hint ?? '', ...(help.more === undefined ? [] : [help.more].flat())].map((piece) => renderToStaticMarkup(createElement('i', null, piece)).slice(3, -4))
  }
  const shows = (html: string, key: Parameters<typeof t>[0]): void => pieces(key).forEach((piece) => expect(html).toContain(piece))
  const hides = (html: string, key: Parameters<typeof t>[0]): void => expect(html).not.toContain(pieces(key)[0])

  it('says the system refused the keys, and leaves the setting on', () => {
    setLanguage(language)
    const html = draw({ annotateGlobalTaken: true })
    shows(html, 'settings.annotate-shortcut-taken')
    hides(html, 'settings.m-annote-la-page-meme-depuis-une-autre')
    expect(html).toContain('checked=""')
  })

  it('keeps the usual text when nothing was refused', () => {
    setLanguage(language)
    shows(draw({}), 'settings.m-annote-la-page-meme-depuis-une-autre')
    hides(draw({}), 'settings.annotate-shortcut-taken')
  })

  it('adds the Wayland caution under a shortcut that is held, and nowhere else', () => {
    setLanguage(language)
    expect(draw({ globalShortcutUncertain: true })).toContain(text('settings.shortcut-wayland'))
    expect(draw({ globalShortcutUncertain: true, annotateGlobalTaken: true })).not.toContain(text('settings.shortcut-wayland'))
    expect(draw({ platform: 'darwin' })).not.toContain(text('settings.shortcut-wayland'))
  })
})
