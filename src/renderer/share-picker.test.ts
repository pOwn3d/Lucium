// « Partager avec … » (SharePicker.tsx) rendered to markup with the real component, no window: the sections, the badges, the box for the sound, and what
// the sheet says about the private windows. The rules that decide what is listed are tested in shared/display-media.test.ts and the answers in
// main/shell/share-picker.test.ts; the colours are tested by stylesheets.test.ts.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SharePickerRequest } from '@shared/display-media'
import { setLanguage } from '@shared/i18n'

vi.mock('./api', () => ({ api: () => ({ shareThumbnails: async () => ({}), answerShare: () => undefined, closeOverlay: () => undefined }), useSnapshot: () => null }))
vi.mock('./use-platform', () => ({ usePlatform: () => 'darwin' }))

import { SharePicker } from './SharePicker'

afterEach(() => setLanguage('fr'))

const REQUEST: SharePickerRequest = {
  id: 'share-1',
  site: 'meet.example',
  choices: [
    { id: 'tab:a', kind: 'tab', label: 'Atelier Lumière' },
    { id: 'tab:meet', kind: 'tab', label: 'Salle — Meet', own: true },
    { id: 'screen:1:0', kind: 'screen', label: 'Écran intégré', detail: '1512 × 982' },
    { id: 'window:5:0', kind: 'window', label: 'Notes — Idées' },
    { id: 'window:9:0', kind: 'window', label: 'Réunion — Meet', own: true }
  ],
  initialId: 'tab:a',
  lastId: null,
  audioKinds: [],
  space: 'Perso'
}
const view = (patch: Partial<SharePickerRequest> = {}) => renderToStaticMarkup(createElement(SharePicker, { request: { ...REQUEST, ...patch } }))
/** The sheet opens on the kind that shows the least among those offered: leaving a kind out opens it on the next one. */
const without = (...kinds: string[]) => REQUEST.choices.filter((c) => !kinds.includes(c.kind))
const windowsFirst = (patch: Partial<SharePickerRequest> = {}) => view({ choices: without('tab'), initialId: 'window:5:0', ...patch })

describe('the picker of what to share', () => {
  it('lists the tabs by name, one line each with its icon, site and space, and draws no preview of them', () => {
    const choices = REQUEST.choices.map((c) => (c.id === 'tab:a' ? { ...c, detail: 'atelier.example' } : c))
    const markup = view({ choices })
    expect(markup).toContain('sp-list')
    expect(markup).toContain('<span class="sp-sub">atelier.example · Perso</span>')
    expect(markup).toContain('sp-site')
    expect(markup).not.toContain('sp-thumb')
    // One column: the list is not the grid of the pictures.
    const css = readFileSync(new URL('./share-picker.css', import.meta.url), 'utf8')
    expect(css).toMatch(/^\.sp-grid\.sp-list \{ grid-template-columns: minmax\(0, 1fr\);/m)
    // « Un onglet » is chosen, the sound is not ticked.
    expect(markup).toMatch(/aria-checked="true"[^>]*>Un onglet</)
    expect(markup).not.toMatch(/type="checkbox"[^>]*checked/)
  })

  it('puts the badges of a card on a line of their own, so the name of the tab keeps the whole width', () => {
    const markup = view({ lastId: 'tab:meet' })
    expect(markup).toMatch(/<div class="sp-meta">(?:(?!sp-badge).)*?Salle — Meet<span class="sp-sub">Perso<\/span><\/span><\/div><div class="sp-badges"><span class="sp-badge sp-here">Réunion en cours<\/span><span class="sp-badge sp-last">Dernier choix<\/span><\/div>/)
    // A card with nothing to say draws no empty line.
    expect(markup.match(/sp-badges/g)).toHaveLength(1)
  })

  it('asks what to share, opens on the tabs of the space and shows nothing of the screen', () => {
    const markup = view()
    expect(markup).toContain('Que partager avec meet.example')
    expect(markup).toMatch(/aria-checked="true"[^>]*>Un onglet</)
    expect(markup).toContain('Une fenêtre</button>')
    expect(markup).toContain('L’écran entier</button>')
    expect(markup).toContain('Un onglet montre seulement sa page')
    expect(markup).toMatch(/aria-selected="true"[^>]*data-share-id="tab:a"/)
    expect(markup).toContain('Réunion en cours')
    expect(markup).not.toContain('Notes — Idées')
    expect(markup).not.toContain('Écran intégré')
    expect(markup).toContain('Onglets ouverts de l’espace Perso')
    expect(markup).toContain('Partager l’onglet</button>')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-busy="true"')
  })

  it('without a tab, opens on the windows, the window of the meeting apart and the last choice named', () => {
    const markup = windowsFirst({ lastId: 'window:5:0' })
    expect(markup).toMatch(/aria-checked="true"[^>]*>Une fenêtre</)
    expect(markup.indexOf('Notes — Idées')).toBeLessThan(markup.indexOf('Cette fenêtre'))
    expect(markup.indexOf('Cette fenêtre')).toBeLessThan(markup.indexOf('Réunion — Meet'))
    expect(markup.match(/Dernier choix/g)).toHaveLength(1)
    expect(markup.match(/aria-selected="true"/g)).toHaveLength(1)
    expect(markup).toContain('Partager la fenêtre</button>')
    const screen = view({ choices: without('tab', 'window'), initialId: 'screen:1:0' })
    expect(screen).toContain('1512 × 982')
    expect(screen).toContain('Partager l’écran</button>')
  })

  it('draws no key in the sheet (design handoff § 14): the keyboard still works, its keys are not written', () => {
    const markup = view()
    expect(markup).toMatch(/<button type="submit" class="lu lu-btn primary" aria-disabled="true" data-action="share">Partager l’onglet<\/button>/)
    expect(markup).not.toContain('<kbd')
    expect(markup).not.toMatch(/[↑↓←→↵⌘]|Esc\b/)
  })

  it('says that the private windows cannot be shared, without naming any', () => {
    expect(view()).toContain('Les fenêtres privées de Lucium ne peuvent pas être partagées.')
  })

  it('offers the sound only for the kinds it can go with, and never ticks it for the person', () => {
    expect(view({ audioKinds: [] })).not.toContain('type="checkbox"')
    expect(windowsFirst({ audioKinds: ['tab', 'screen'] })).not.toContain('type="checkbox"')
    const markup = view({ audioKinds: ['tab'] })
    expect(markup).toContain('Partager aussi le son de l’onglet')
    expect(markup).toContain('type="checkbox"')
    expect(markup).not.toContain('checked=""')
  })

  it('says why the screen cannot be shared, under the choices of a window and of the screen only', () => {
    expect(windowsFirst({ screenBlocked: true })).toContain('Enregistrement de l’écran')
    expect(view({ screenBlocked: true })).not.toContain('Enregistrement de l’écran')
  })

  it('has the same sentences in English', () => {
    setLanguage('en')
    const markup = view({ audioKinds: ['tab'] })
    expect(markup).toContain('What do you want to share with meet.example?')
    expect(markup).toContain('Current meeting')
    expect(markup).toContain('Also share the sound of the tab')
    expect(markup).toContain('Share the tab')
    expect(markup).toContain('Lucium’s private windows cannot be shared.')
  })

  it('writes no colour of its own, in the sheet or its stylesheet', () => {
    const source = readFileSync(new URL('./SharePicker.tsx', import.meta.url), 'utf8')
    const css = readFileSync(new URL('./share-picker.css', import.meta.url), 'utf8')
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
  })
})
