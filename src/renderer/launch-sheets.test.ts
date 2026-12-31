// The sheets of the launch, rendered to markup with the real components (no window): the news of an update, the
// question "Quitter ce site ?", and the group Accessibilité at the head of Apparence.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))
// The system the keys of a sheet are drawn for (a markup drawn alone has no snapshot to say it).
const system = vi.hoisted(() => ({ platform: 'darwin' as 'darwin' | 'win32' | 'linux' }))
vi.mock('./use-platform', () => ({ usePlatform: () => system.platform }))

import { LeaveSheet } from './LeaveSheet'
import { CategoryContent } from './SettingsCategories'
import { FoldPassContext } from './settings-context'
import { WhatsNewView } from './WhatsNewSheet'
import { dropDown } from './render.test-support'
import { frenchSpaces } from '@shared/french-typography'

afterEach(() => setLanguage('fr'))
const noop = () => undefined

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

  it('is the sheet of 880 px, shows every heading with its changes under the summary, and offers to keep one of them', () => {
    const markup = view(sheet())
    expect(markup).toContain('Nouveautés de Lucium 0.2.0')
    expect(markup).toContain('12 décembre 2026')
    expect(markup).toContain('data-width="880"')
    // The filter stands at the right of the header: every heading first, then one by one.
    expect(dropDown(markup, 'Rubriques')?.options.map((option) => option.label)).toEqual(['Toutes les rubriques', 'Ajouts', 'Sécurité'])
    expect(markup.indexOf('lu-sheet-tools')).toBeGreaterThan(-1)
    expect(markup).not.toContain('role="radio"')
    expect(markup.match(/<li>/g)).toHaveLength(8)
    expect(markup).toContain('Le résumé.')
    expect(markup.indexOf('<h3 class="news-heading">Ajouts</h3>')).toBeLessThan(markup.indexOf('<h3 class="news-heading">Sécurité</h3>'))
  })

  it('has no filter when there is one heading only', () => {
    expect(dropDown(view(sheet({ sections: [{ kind: 'added', name: 'Added', points: points(1) }] })), 'Rubriques')).toBeFalsy()
  })

  it('names the headings in the language of the interface, whatever the language of the notes, and keeps a heading it does not know', () => {
    setLanguage('es')
    const markup = view(sheet({ sections: [{ kind: 'security', name: 'Security', points: points(1) }, { kind: 'other', name: 'Merci', points: points(1) }] }))
    expect(markup).toContain('>Seguridad<')
    expect(markup).toContain('>Merci<')
  })

  it('offers "Ne plus montrer" only to the sheet an update opened', () => {
    expect(view(sheet())).toContain('Ne plus montrer')
    expect(view(sheet({ fromUpdate: false }))).not.toContain('Ne plus montrer')
  })

  it('says it when the changelog holds nothing for the version, with no filter', () => {
    const markup = view(sheet({ date: '', intro: '', sections: [] }))
    expect(markup).toContain('Le journal des changements ne dit rien de cette version.')
    expect(markup).not.toContain('role="radio')
  })
})

describe('"Quitter cette page ?"', () => {
  const view = (site = 'exemple.fr') => renderToStaticMarkup(createElement(LeaveSheet, { request: { id: 'leave-1', site } }))

  it('asks the question, with the host in bold, « Rester sur la page » as the primary button and no key badge', () => {
    const markup = view()
    // The frame of every other sheet: an icon in its head, the buttons in its foot.
    expect(markup).toMatch(/role="alertdialog"[^>]*data-sheet="leave"|data-sheet="leave"[^>]*role="alertdialog"/)
    expect(markup).toMatch(/<header class="lu-sheet-head"><span class="lu-gravity attention"><span class="lu-icon"/)
    expect(markup).toMatch(/<footer class="lu-sheet-foot[^>]*>.*Rester sur la page/)
    expect(markup).toContain(frenchSpaces('Quitter cette page ?'))
    expect(markup).toContain('Le site <b>exemple.fr</b> signale que ce que vous avez saisi n’est peut-être pas enregistré.')
    expect(markup).toMatch(/class="lu lu-btn primary"[^>]*data-action="confirm"[^>]*>Rester sur la page<\/button>/)
    expect(markup).toMatch(/class="lu lu-btn secondary"[^>]*data-action="cancel"[^>]*>Quitter la page<\/button>/)
    expect(markup).not.toContain('<kbd>')
  })

  it('says "Leave page", not "Quit", in English', () => {
    setLanguage('en')
    expect(view('example.com')).toMatch(/data-action="cancel"[^>]*>Leave page</)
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
