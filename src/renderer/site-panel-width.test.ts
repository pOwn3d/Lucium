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

const widest = (keys: string[], language: string): { key: string; width: number } =>
  keys
    .map((key) => ({ key, width: (CATALOGUES[language]![key] ?? '').length * ADVANCE + BUTTON_CHROME }))
    .sort((a, b) => b.width - a.width)[0]!

describe('the width of the panel of the site', () => {
  it('is bounded to the window, as it always was', () => {
    expect(rule(panelCss, 'body.overlay .scc')).toMatch(/max-width:\s*calc\(100vw - \d+px\)/)
  })

  for (const language of ['fr', 'en', 'es']) {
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

  it('does not cap the choice of a permission nor let it shrink under its text', () => {
    const choice = rule(panelCss, 'body.overlay .scc-perm-choice')
    expect(choice).toMatch(/flex:\s*none/)
    expect(choice).not.toMatch(/max-width:\s*\d/)
  })

  it('does not let the list of the blocking mode shrink under its answer', () => {
    expect(rule(shieldsCss, '.shields-mode .lu-select')).toMatch(/flex:\s*none/)
  })
})
