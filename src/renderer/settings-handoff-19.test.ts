// The rules of the design handoff §§ 19.3, 19.4 and 19.12 for the Settings window, read in the markup the pages draw and in the text of the sheets:
// the column of 720 px, the « i » for a long help only, the line of a feature in three lines, the guide card with its glyph, the plain row of « Retouches »,
// a choice drawn as a relief and never as a ring, a field whose ring replaces its contour.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import uiSheet from './ui/ui.css?raw'
import presetsSheet from './settings-presets.css?raw'
import settingsSheet from './settings.css?raw'
import { Check, FeatureCheck, Row } from './settings-parts'

vi.mock('./api', () => ({
  api: () => ({ dispatch: () => undefined, openOverlay: () => undefined, closeOverlay: () => undefined }),
  useSnapshot: () => null
}))
const { SettingsView } = await import('./SettingsWindow')

const ctx = { now: 1, newId: () => 'id' }
const snapshot = (): UiSnapshot => ({ state: createInitialState(ctx), extensions: [], downloads: [] }) as unknown as UiSnapshot
const page = (hash: string): string => {
  vi.stubGlobal('location', { hash })
  return renderToStaticMarkup(createElement(SettingsView, { snapshot: snapshot(), initialQuery: '', initialGuide: null, initialGuideRecord: null }))
}
const sheet = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '')

beforeAll(() => {
  vi.stubGlobal('window', { lucium: {} })
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => run())
})
beforeEach(() => setLanguage('fr'))

describe('the column of the Settings (§ 19.4)', () => {
  it('is 720 px at the most and stays at the left, next to the navigation', () => {
    expect(sheet(settingsSheet)).toMatch(/\.settings-content > \* \{ max-width: 720px; \}/)
    expect(sheet(settingsSheet)).not.toMatch(/\.settings-content > \*[^{]*\{[^}]*margin[^}]*auto/)
  })
})

describe('the « i » of a row (§ 8.2, § 19.12)', () => {
  const SHORT = 'Une phrase de plus.'
  const LONG = 'Le texte entier : le mécanisme, les limites et les cas à part, qui ne tiennent pas sur une ligne.'

  it('is not drawn for a short help beside a line of help already visible, and the text stays for the search', () => {
    const html = renderToStaticMarkup(createElement(Row, { label: 'Moteur', hint: 'Une ligne.', more: SHORT }))
    expect(html).not.toContain('pref-learn')
    expect(html).toContain(`<div class="pref-more-text"`)
    expect(html).toContain(SHORT)
  })

  it('is drawn for a long help, and for a short one when the row has no line of help', () => {
    expect(renderToStaticMarkup(createElement(Row, { label: 'Moteur', hint: 'Une ligne.', more: LONG }))).toContain('pref-learn')
    expect(renderToStaticMarkup(createElement(Row, { label: 'Moteur', more: SHORT }))).toContain('pref-learn')
    expect(renderToStaticMarkup(createElement(Check, { label: 'Moteur', hint: 'Une ligne.', more: SHORT, checked: true, onChange: () => undefined }))).not.toContain('pref-learn')
    expect(renderToStaticMarkup(createElement(Check, { label: 'Moteur', hint: 'Une ligne.', more: [SHORT, SHORT + '!'], checked: true, onChange: () => undefined }))).toContain('pref-learn')
  })
})

describe('the line of a feature (§ 19.12)', () => {
  it('has its cost tags in the head, at the right of the name and of its « i », then one line of help', () => {
    const html = renderToStaticMarkup(createElement(FeatureCheck, { label: 'Arbre', hint: 'Une ligne.', costs: ['Mémoire'], more: ['Le texte entier'], checked: true, onChange: () => undefined, settingKey: 'tabTree' }))
    const head = /<div class="pref-feature-head">(.*?)<\/ul>/s.exec(html)![1]!
    expect(head.indexOf('<label')).toBeLessThan(head.indexOf('pref-learn'))
    expect(html.indexOf('class="pref-cost"')).toBeLessThan(html.indexOf('class="pref-hint"'))
    expect(html).not.toContain('pref-more-toggle')
  })

  it('says once that a feature that is off costs nothing, under the title of the page', () => {
    const html = page('#features')
    expect(html.split(t('settings.fonctions-coupee-ne-coute-rien')).length - 1).toBe(1)
  })
})

describe('« Pour commencer » and « Extensions et outils » (§ 19.12)', () => {
  it('say the guide in one sentence with the glyph sparkle, not a count and a glowing dot', () => {
    const html = page('#home')
    expect(html).toContain('Les réglages les plus importants, une question à la fois.')
    expect(html).not.toMatch(/questions au plus/)
    expect(/class="guide-card-mark"[^>]*><span class="lu-icon"/.test(html)).toBe(true)
  })

  it('draws « Retouches » as a row like the others under its own title, not as a framed warning (planche Q09)', () => {
    const html = page('#tools')
    expect(html).toContain('<span class="pref-title">Retouches</span>')
    const section = html.split('<span class="pref-title">Retouches</span>')[1]!.split('</section>')[0]!
    expect(section).toContain('data-setting="boostsEnabled"')
    expect(section).not.toContain('pref-icon')
    expect(section).not.toContain('with-icons')
  })

  it('hide « Rétablir les valeurs par défaut » when nothing changed', () => {
    expect(page('#tabs')).not.toContain(t('settings.reset-button'))
  })
})

describe('a choice and a focus are two things (§ 19.3)', () => {
  it('draws the chosen button of « Renforcée » and « Équilibré » as a relief, with no ring in the accent', () => {
    const chosen = /\.preset-buttons > button\[aria-checked='true'\] \{([^}]*)\}/.exec(sheet(presetsSheet))![1]!
    expect(chosen).toContain('box-shadow: var(--shadow-s)')
    // The one contour is the decorative line of the dark scheme, none in light: never a ring.
    expect(chosen).toContain('inset 0 0 0 1px light-dark(transparent, var(--ligne))')
    expect(chosen).not.toMatch(/accent/)
  })

  it('has a field whose ring replaces its contour: no border and ring together', () => {
    expect(sheet(settingsSheet)).toMatch(/\.settings-window input\.field:focus \{ border-color: transparent; outline: 2px solid var\(--focus\)/)
    expect(sheet(uiSheet)).toMatch(/\.lu-field input:focus-visible \{ border-color: transparent; outline: 2px solid/)
    expect(sheet(uiSheet)).toMatch(/\.lu-search:focus-within \{ border-color: transparent; outline: 2px solid/)
  })
})

describe('« Aperçu en direct » is the head of the page (§ 19.12)', () => {
  // The first group of a page is the first thing drawn after the preview card: nothing of the page comes before it, and it is drawn once.
  const beforePreview = (hash: string): string => {
    const html = page(hash)
    expect(html.split('preview-card').length - 1).toBe(1)
    const content = html.slice(html.indexOf('settings-content'))
    return content.slice(0, content.indexOf('preview-card'))
  }

  it.each(['#appearance'])('puts the card first on %s, before any group of settings', (hash) => {
    expect(beforePreview(hash)).not.toContain('pref-section')
  })

  it.each(['#home', '#tabs', '#navigation'])('draws no preview on %s', (hash) => {
    expect(page(hash)).not.toContain('preview-card')
  })
})
