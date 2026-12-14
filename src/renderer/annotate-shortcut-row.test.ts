// The row of ⌥⌘M from any application says what the system answered: it annotates the page, or the keys were refused. Drawn with no window.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'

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

  it('says the system refused the keys, and leaves the setting on', () => {
    setLanguage(language)
    const html = draw({ annotateGlobalTaken: true })
    expect(html).toContain(text('settings.annotate-shortcut-taken'))
    expect(html).not.toContain(text('settings.m-annote-la-page-meme-depuis-une-autre'))
    expect(html).toContain('checked=""')
  })

  it('keeps the usual text when nothing was refused', () => {
    setLanguage(language)
    expect(draw({})).toContain(text('settings.m-annote-la-page-meme-depuis-une-autre'))
    expect(draw({})).not.toContain(text('settings.annotate-shortcut-taken'))
  })

  it('adds the Wayland caution under a shortcut that is held, and nowhere else', () => {
    setLanguage(language)
    expect(draw({ globalShortcutUncertain: true })).toContain(text('settings.shortcut-wayland'))
    expect(draw({ globalShortcutUncertain: true, annotateGlobalTaken: true })).not.toContain(text('settings.shortcut-wayland'))
    expect(draw({ platform: 'darwin' })).not.toContain(text('settings.shortcut-wayland'))
  })
})
