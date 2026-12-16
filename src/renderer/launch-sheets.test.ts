// The sheets of the launch, rendered to markup with the real components (no window): the welcome of the first launch, the news of an update, the
// question "Quitter ce site ?", and the group Accessibilité at the head of Apparence.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import type { ImportSourceInfo } from '@shared/import-sources'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))
// The system the keys of a sheet are drawn for (a markup drawn alone has no snapshot to say it).
const system = vi.hoisted(() => ({ platform: 'darwin' as 'darwin' | 'win32' | 'linux' }))
vi.mock('./use-platform', () => ({ usePlatform: () => system.platform }))

import { LeaveSheet } from './LeaveSheet'
import { CategoryContent } from './SettingsCategories'
import { FoldPassContext } from './settings-context'
import { WelcomeView } from './WelcomeSheet'
import { WhatsNewView } from './WhatsNewSheet'
import { dropDown } from './render.test-support'
import { frenchSpaces } from '@shared/french-typography'

afterEach(() => setLanguage('fr'))
const noop = () => undefined
const source = (id: string, name: string, found: boolean): ImportSourceInfo => ({ id, name, blurb: '', categories: ['bookmarks'], profiles: [], found })

describe('the welcome of the first launch', () => {
  const view = (patch: Partial<Parameters<typeof WelcomeView>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(WelcomeView, { sources: [source('arc', 'Arc', true), source('chrome', 'Google Chrome', false), source('safari', 'Safari', true), source('brave', 'Brave', true)], appearance: 'auto', isDefault: false, onImport: noop, onAppearance: noop, onDefault: noop, onClose: noop, ...patch })
    )

  it('names the browsers it found among the four people come from, offers light, dark or the Mac, and the default browser', () => {
    const markup = view()
    expect(markup).toContain(frenchSpaces('Trouvés sur cet ordinateur : Arc, Safari.'))
    expect(markup).not.toContain('Brave')
    // The look is the segmented selector of § 11: « Automatique », « Clair », « Sombre », the first one chosen here.
    expect(markup.match(/role="radio"/g)).toHaveLength(3)
    expect(markup).toMatch(/role="radio" aria-checked="true" tabindex="0">Automatique</)
    expect(markup.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(markup).toContain('Définir comme navigateur par défaut')
    expect(markup).toContain('Plus tard')
  })

  it('is the sheet of 440 px of the handoff: « Plus tard » at the left of the foot, the main button « C’est prêt » at the right', () => {
    const markup = view({ onDiscover: noop })
    expect(markup).toContain('data-width="440"')
    expect(markup).toMatch(/lu-foot-start[^>]*><button[^>]*>Plus tard<\/button><\/span>/)
    expect(markup).toMatch(/<button type="button" class="lu lu-btn primary"[^>]*>C’est prêt<\/button><\/footer>/)
    expect((markup.match(/lu-btn primary/g) ?? []).length).toBe(1)
  })

  it('says so when no browser is found, and no longer offers the default browser once it is', () => {
    expect(view({ sources: [] })).toContain('Aucun autre navigateur trouvé sur cet ordinateur')
    const markup = view({ isDefault: true })
    expect(markup).toContain('Lucium est votre navigateur par défaut.')
    expect(markup).not.toContain('Définir comme navigateur par défaut')
  })
})

describe('the news of an update', () => {
  const points = (count: number, from = 1) => Array.from({ length: count }, (_, i) => ({ title: `Point ${from + i}`, text: `Texte ${from + i}` }))
  const sheet = (patch: Partial<Parameters<typeof WhatsNewView>[0]['sheet']> = {}) => ({
    version: '0.2.0',
    date: '2026-12-12',
    intro: 'Le résumé.',
    sections: [{ kind: 'added' as const, name: 'Added', points: points(6) }, { kind: 'security' as const, name: 'Security', points: points(2, 7) }],
    fromUpdate: true,
    ...patch
  })
  const view = (value: ReturnType<typeof sheet>) => renderToStaticMarkup(createElement(WhatsNewView, { sheet: value, onClose: noop, onNever: noop }))

  it('is the sheet of 720 px of the handoff § 9, with one segment per heading, named by the interface, and lists every change of the first one under the summary', () => {
    const markup = view(sheet())
    expect(markup).toContain('Nouveautés de Lucium 0.2.0')
    expect(markup).toContain('12 décembre 2026')
    expect(markup).toContain('data-width="720"')
    expect(markup.match(/role="radio"/g)).toHaveLength(2)
    expect(markup).toMatch(/role="radio" aria-checked="true" tabindex="0">Ajouts</)
    expect(markup).toMatch(/role="radio" aria-checked="false" tabindex="-1">Sécurité</)
    expect(markup.match(/<li>/g)).toHaveLength(6)
    expect(markup).toContain('Le résumé.')
    // The changes are a region named by the heading shown.
    expect(markup).toMatch(/role="region" aria-label="Ajouts"/)
  })

  it('draws the headings as a drop-down beyond five, as the segmented selector holds five at most', () => {
    const many = ['added', 'changed', 'deprecated', 'removed', 'fixed', 'security'] as const
    const markup = view(sheet({ sections: many.map((kind) => ({ kind, name: kind, points: points(1) })) }))
    expect(markup).not.toContain('role="radio"')
    expect(dropDown(markup, 'Rubriques')?.options).toHaveLength(6)
  })

  it('names the tabs in the language of the interface, whatever the language of the notes, and keeps a heading it does not know', () => {
    setLanguage('es')
    const markup = view(sheet({ sections: [{ kind: 'security', name: 'Security', points: points(1) }, { kind: 'other', name: 'Merci', points: points(1) }] }))
    expect(markup).toContain('>Seguridad<')
    expect(markup).toContain('>Merci<')
  })

  it('offers "Ne plus montrer" only to the sheet an update opened', () => {
    expect(view(sheet())).toContain('Ne plus montrer')
    expect(view(sheet({ fromUpdate: false }))).not.toContain('Ne plus montrer')
  })

  it('says it when the changelog holds nothing for the version, with no segment', () => {
    const markup = view(sheet({ date: '', intro: '', sections: [] }))
    expect(markup).toContain('Le journal des changements ne dit rien de cette version.')
    expect(markup).not.toContain('role="radio')
  })
})

describe('"Quitter ce site ?"', () => {
  it('names the site, defaults to "Rester" (the primary button) and offers "Quitter" with its key', () => {
    const markup = renderToStaticMarkup(createElement(LeaveSheet, { request: { id: 'leave-1', site: 'exemple.fr' } }))
    expect(markup).toContain('role="alertdialog"')
    expect(markup).toContain('exemple.fr')
    expect(markup).toContain(frenchSpaces('Quitter ce site ?'))
    expect(markup).toMatch(/class="lu lu-btn primary"[^>]*data-action="confirm"[^>]*>Rester<kbd>↩<\/kbd>/)
    expect(markup).toMatch(/class="lu lu-btn secondary"[^>]*data-action="cancel"[^>]*>Quitter<kbd>⌘↩<\/kbd>/)
    expect(markup).not.toContain('ne seront peut-être pas')
  })

  // In English, "Quit" means closing the application: the button of a site says "Leave".
  it('says "Leave", not "Quit", in English', () => {
    setLanguage('en')
    const markup = renderToStaticMarkup(createElement(LeaveSheet, { request: { id: 'leave-1', site: 'example.com' } }))
    expect(markup).toMatch(/data-action="cancel"[^>]*>Leave<kbd>/)
  })

  it('offers « Quitter » with Ctrl+Entrée where there is no Command key', () => {
    system.platform = 'linux'
    try {
      const markup = renderToStaticMarkup(createElement(LeaveSheet, { request: { id: 'leave-1', site: 'exemple.fr' } }))
      expect(markup).toMatch(/data-action="cancel"[^>]*>Quitter<kbd>Ctrl\+Entrée<\/kbd>/)
      expect(markup).not.toContain('⌘')
    } finally {
      system.platform = 'darwin'
    }
  })
})

describe('Mon Lucium › Interface', () => {
  it('is the first group of the category: the look of Lucium, the size, then the three preferences that can be forced', () => {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const snapshot = { state, extensions: [], downloads: [] } as unknown as UiSnapshot
    const markup = renderToStaticMarkup(createElement(FoldPassContext.Provider, { value: 'all' as const }, createElement(CategoryContent, { pane: 'appearance', snapshot, update: noop, goTo: noop })))
    const order = ['interfaceAppearance', 'uiScale', 'forceReduceMotion', 'forceHighContrast', 'forceReduceTransparency', 'hoverCards'].map((key) => markup.indexOf(`data-setting="${key}"`))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(markup.indexOf('<span class="pref-title">Interface</span>')).toBeGreaterThan(-1)
    expect(markup.indexOf('<span class="pref-title">Interface</span>')).toBeLessThan(order[0]!)
  })
})
