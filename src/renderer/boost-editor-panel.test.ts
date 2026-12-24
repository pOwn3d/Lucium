// The Tweak editor drawn to markup with the real component: the header with Style / Code, the strip of the Tweaks of the site
// that has to stay, the foot with the switch and the export; and the stylesheet that carries the size the shell lays the Eraser layer out with (ZAP_PANEL).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { frenchSpaces } from '@shared/french-typography'
import { ZAP_PANEL } from '@shared/boost'
import { NEUTRAL_TINT, type Boost } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import css from './boosts-editor.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))

import { BoostEditor, CodeView } from './BoostEditor'

const boost = (id: string, name: string, enabled = true): Boost => ({ id, name, host: 'exemple.fr', enabled, css: '', js: '', zoom: 1, zap: [], tint: NEUTRAL_TINT })

function render(options: { boosts?: Boost[]; sharing?: boolean; id?: string } = {}): string {
  const state = createInitialState({ now: 1, newId: () => 'x' })
  holder.snapshot = { state: { ...state, boosts: options.boosts ?? [], settings: { ...state.settings, boostSharing: options.sharing ?? true } } }
  return renderToStaticMarkup(createElement(BoostEditor, { host: 'www.exemple.fr', ...(options.id ? { id: options.id } : {}) }))
}

beforeEach(() => setLanguage('fr'))

describe('the Tweak editor', () => {
  it('opens on Style with a Code tab, the name of the Tweak, and the switch of the Tweak on its site', () => {
    const html = render()
    expect(html).toMatch(/role="tab" aria-selected="true" tabindex="0" class="on">Style</)
    expect(html).toMatch(/role="tab" aria-selected="false" tabindex="-1" class="" title="[^"]*">Code</)
    expect(html).toContain('Ma Retouche')
    expect(html).toMatch(/role="switch"[^>]*aria-label="Retouche active sur exemple.fr"/)
    expect(html).toContain('checked=""')
  })

  it('keeps the strip of the Tweaks of the site: one chip for each, the open one marked, and one to start another', () => {
    const html = render({ boosts: [boost('a', 'Lecture sombre'), boost('b', 'Zoom')], id: 'b' })
    expect(html).toContain('aria-label="Retouches de ce site"')
    expect(html).toMatch(/aria-current="true"[^>]*disabled=""[^>]*>Zoom</)
    expect(html).toContain('Lecture sombre')
    expect(html).toContain('+ Nouvelle Retouche')
  })

  it('offers the export in its foot only when sharing is on, and not before there is something to send', () => {
    expect(render({ sharing: false })).not.toContain('Exporter…')
    // Left out, not greyed (SPEC § 20.10).
    expect(render({ sharing: true })).not.toContain('Exporter…')
    expect(render({ sharing: true, boosts: [boost('a', 'Lecture sombre')], id: 'a' })).toMatch(/<button class="bx-export">Exporter…<\/button>/)
  })

  it('shows a Tweak that is off with its switch off', () => {
    const html = render({ boosts: [boost('a', 'Lecture sombre', false)], id: 'a' })
    expect(html).not.toContain('checked=""')
  })

  it('says under the code how to leave the field, where Tab indents: the field points at that line', () => {
    const noop = (): void => undefined
    const draft = { name: 'Ma Retouche', enabled: true, css: '', js: '', zoom: 1, zap: [], tint: NEUTRAL_TINT }
    for (const view of ['css', 'js'] as const) {
      const html = renderToStaticMarkup(createElement(CodeView, { view, draft, savedJs: '', previewNote: null, onView: noop, onEdit: noop, onSaveScript: noop, onPreview: noop, onZap: noop, onDevTools: noop }))
      const described = /<textarea[^>]*aria-describedby="([^"]+)"/.exec(html)?.[1]
      expect(described, view).toBeTruthy()
      expect(html).toContain(`<p id="${described}" class="bx-keys">${frenchSpaces('Tab ajoute deux espaces ; ⇧Tab sort du champ, Échap revient à Style.')}</p>`)
    }
  })

  it('gives the cross that deletes a Tweak of the site a target of 26 px that does not overlap the chip it sits beside', () => {
    const rule = /\n\.bx-site-x \{([^}]*)\}/.exec(css)?.[1] ?? ''
    const length = (name: string): number => Number(new RegExp(`(?:^|;)\\s*${name}:\\s*(-?\\d+(?:\\.\\d+)?)px`).exec(rule)?.[1] ?? NaN)
    expect(length('width')).toBeGreaterThanOrEqual(26)
    expect(length('height')).toBeGreaterThanOrEqual(26)
    expect(rule).not.toMatch(/margin[^;]*-\d/)
  })

  it('is a popover of 480 px in every view, whose controls are 26 px or more and whose text is 12 px or more (SPEC § 20.10)', () => {
    expect(ZAP_PANEL.width).toBe(480)
    expect(/\n\.bx \{[^}]*?\bwidth: 480px/.exec(css)).not.toBeNull()
    // The Style view only grows in height: a popover that changes width jumps (designer answer 5, card 1790).
    expect(/\n\.bx\.bx-wide \{([^}]*)\}/.exec(css)?.[1]).not.toMatch(/width/)
    const minHeight = (selector: string): number => Number(new RegExp(`\\n${selector.replace(/[.]/g, '\\.')} \\{[^}]*?min-height: (\\d+)px`).exec(css)?.[1] ?? NaN)
    for (const selector of ['.bx-site', '.bx-export', '.bx-tabs button, .bx-seg button']) expect(minHeight(selector), selector).toBeGreaterThanOrEqual(26)
    for (const size of css.matchAll(/font(?:-size)?:[^;}]*?\b(\d+(?:\.\d+)?)px/g)) expect(Number(size[1]), size[0]).toBeGreaterThanOrEqual(12)
  })

  it('has a stylesheet with the width and the height the shell gives the zap layer', () => {
    expect(css).toContain(`width: ${ZAP_PANEL.width}px;`)
    expect(css).toContain(`max-height: ${ZAP_PANEL.height}px; max-width: none;`)
  })

  // Measured in Chromium: the colours, the fonts, the two rows and the foot need 470 px, 513 px with the strip of the Tweaks of the site. At a fixed
  // 460 px the row of the Eraser sat under the foot, out of sight, as soon as the site had a Tweak.
  it('takes the height of its content in the Style view, so that no row is left under the foot', () => {
    const rule = (selector: string): string => new RegExp(`\\n${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
    expect(rule('.bx')).not.toMatch(/(^|;)\s*height:/)
    expect(rule('.bx')).toMatch(/display: flex; flex-direction: column/)
    expect(rule('.bx-card')).toMatch(/flex: 1; min-height: 0/)
    expect(rule('.bx-card')).not.toMatch(/(^|;)\s*height:/)
    expect(ZAP_PANEL.height).toBeGreaterThanOrEqual(520)
  })
})

describe('the size and the faces of the Tweak editor (planche A04)', () => {
  it('has a button on each side of the size: one step smaller, one step larger', () => {
    const html = render()
    expect(html).toMatch(/<button aria-label="Texte plus petit"[^>]*>−<\/button>/)
    expect(html).toMatch(/<button aria-label="Texte plus grand"[^>]*>\+<\/button>/)
    expect(html).toContain(frenchSpaces('100 %'))
  })

  it('names each tile by the family of its face, the face itself in the bubble, and shows twelve families first', () => {
    const html = render()
    const names = [...html.matchAll(/<span class="bx-font-name">([^<]*)<\/span>/g)].map((match) => match[1]!)
    expect(names).toHaveLength(30)
    expect(new Set(names.slice(0, 12)).size).toBe(12)
    expect(names.slice(0, 6)).toEqual(['Système', 'Humaine', 'Géométrique', 'Arrondie', 'Garalde', 'Didone'])
    expect(html).toContain('title="Baskerville" aria-label="Baskerville, Réale"')
  })
})

describe('the panel is legible (design proposal 8)', () => {
  it('gives the names of the fonts three columns, and keeps « Réinitialiser » readable while there is nothing to reset', () => {
    expect(css.match(/\.bx-fonts \{[^}]*grid-template-columns: repeat\(3,/)).not.toBeNull()
    const disabled = css.match(/\.bx-reset:disabled \{([^}]*)\}/)![1]!
    expect(disabled).toContain('color: var(--text-2)')
    expect(disabled).not.toContain('opacity: 0')
  })
})
