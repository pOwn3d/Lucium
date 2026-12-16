// The panel of the site must be wide enough for the longest text of its lists, in French, English and Spanish: « Réglage général » (blocking mode) and
// « Comme partout » (the answer of a permission that follows the answer for every site) were cut with an ellipsis at 340 px, the second one by a
// 112 px cap. No layout engine runs here, so the check is an estimate on the real catalogues: the width of a text is its length times a generous
// average advance of the system font, and what the lists need is compared with what the declared card width leaves them. The CSS rules that let
// the lists keep their width (no cap, no shrinking) are read as they are written.

import { describe, expect, it } from 'vitest'
import { en } from '@shared/i18n-en'
import { es } from '@shared/i18n-es'
import { fr } from '@shared/i18n-fr'
import panelCss from './site-panel.css?raw'
import shieldsCss from './shields.css?raw'

/** The declarations of the rule written exactly with this selector. */
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no rule "${selector}"`)
  return css.slice(start, css.indexOf('}', start))
}

const CATALOGUES = { fr, en, es } as Record<string, Record<string, string>>
/** Average advance of the system font at 13 px, medium weight, taken high (0.6 em) so that the estimate errs on the side of a wider list. */
const ADVANCE = 13 * 0.6
/** Padding of the button of a list (left 12, right 8), the gap before its chevron (8) and the chevron (16), from ui.css and ui-tokens.css. */
const BUTTON_CHROME = 12 + 8 + 8 + 16

const cardWidth = Number(/width:\s*(\d+)px/.exec(rule(panelCss, 'body.overlay .scc'))![1])
/** The card has 9 px of padding on each side; the rows of the list scroll area take the rest. */
const rowWidth = cardWidth - 18
const BADGE = 33
const GAPS = 7 * 2
/** What the name of a permission and the line under it keep when the choice takes its width: a name such as « Partage d’écran » wraps in less. */
const TEXT_MIN = 110
/** A tile of the grid of page actions: two columns with an 8 px gap, 10 px of padding on each side, a 16 px icon and a gap of 8 px before the label. */
const TILE_LABEL = (rowWidth - 8) / 2 - 20 - 16 - 8
/** A label may take two lines in its tile (never three, never cut): the grid is as high as its highest row, 44 px. */
const TILE_LINES = 2

const widest = (keys: string[], language: string): { key: string; width: number } =>
  keys
    .map((key) => ({ key, width: (CATALOGUES[language]![key] ?? '').length * ADVANCE + BUTTON_CHROME }))
    .sort((a, b) => b.width - a.width)[0]!

describe('the width of the panel of the site', () => {
  it('is bounded to the window, as it always was', () => {
    expect(rule(panelCss, 'body.overlay .scc')).toMatch(/max-width:\s*calc\(100vw - \d+px\)/)
  })

  // The card went from 420 to 360 px (SPEC § 19.9) when the grid of page actions left, and is 420 again now that the grid is back at the top (card 1793, decision of
  // the project lead). Measured in Chromium with the real panel: no label takes more than two lines at either width, but at 360 px three tiles wrap in French and four
  // in Spanish, at 420 px one in French and one in Spanish and none in English; 420 px is also the width the answers of the lists were sized for.
  it('is 420 px wide: the grid of page actions needs it, and the answers of the lists keep their room', () => {
    expect(cardWidth).toBe(420)
  })

  for (const language of ['fr', 'en', 'es']) {
    it(`leaves the label of a tile of page actions its two lines, in ${language}`, () => {
      const keys = ['cmd.rechercher-dans-la-page', 'toolbar.capturer', 'translate.translate', 'json-panel.titre', 'toolbar.retoucher-ce-site', 'toolbar.partager', 'toolbar.annoter-la-page-titre', 'toolbar.toutes-les-notes', 'toolbar.ajouter-une-vue-scindee', 'menu.code-qr-de-cette-page']
      for (const key of keys) {
        const lines = Math.ceil(((CATALOGUES[language]![key] ?? '').length * (14 * 0.6)) / TILE_LABEL)
        expect(lines, `${key}: ${(CATALOGUES[language]![key] ?? '').length} characters in ${Math.round(TILE_LABEL)} px`).toBeLessThanOrEqual(TILE_LINES)
      }
    })

    it(`leaves the choice of a permission its full answer and the name its room, in ${language}`, () => {
      const choice = widest(['site-panel.comme-partout', 'site-panel.demander', 'site-panel.autoriser', 'site-panel.bloquer'], language)
      expect(rowWidth - BADGE - GAPS - choice.width, `${choice.key}: ${Math.round(choice.width)} px in a row of ${rowWidth} px`).toBeGreaterThanOrEqual(TEXT_MIN)
    })

    it(`leaves the blocking mode its answer beside its label, in ${language}`, () => {
      const answer = widest(['shields.mode-general', 'blocking-settings.standard', 'blocking-settings.strict'], language)
      const labelWidth = (CATALOGUES[language]!['shields.mode-pour-ce-site'] ?? '').length * 12 * 0.6
      expect(rowWidth - 4 - 8 - labelWidth - answer.width, `${answer.key}: ${Math.round(answer.width)} px`).toBeGreaterThanOrEqual(0)
    })
  }

  it('lets the row of a permission and the row of the blocking mode wrap', () => {
    expect(rule(panelCss, 'body.overlay .scc-perm')).toMatch(/flex-wrap:\s*wrap/)
    expect(rule(shieldsCss, '.shields-mode')).toMatch(/flex-wrap:\s*wrap/)
  })

  it('does not cap the choice of a permission nor let it shrink under its text', () => {
    const choice = rule(panelCss, 'body.overlay .scc-perm-choice')
    expect(choice).toMatch(/flex:\s*none/)
    expect(choice).not.toMatch(/max-width:\s*\d/)
  })

  it('does not let the list of the blocking mode shrink under its answer', () => {
    expect(rule(shieldsCss, '.shields-mode .lu-select')).toMatch(/flex:\s*none/)
  })
})
