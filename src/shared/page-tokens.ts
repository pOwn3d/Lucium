// The tokens of the new interface for a page the application writes into a document of its own (an error page, the bar of the reader): no stylesheet of the
// application reaches it, so the declarations it reads are copied from the sheets (tokens.css, ui-tokens.css) and set on an element of the page. No colour
// is written anywhere else.

import tokensCss from '../renderer/tokens.css?raw'
import uiTokensCss from '../renderer/ui/ui-tokens.css?raw'

const NEW_BLOCK = tokensCss.slice(tokensCss.indexOf('The tokens of the new interface'))
/** The six names whose new value is read inside `.lu` (and follows a ready theme). */
const UI_BLOCK = uiTokensCss.slice(uiTokensCss.indexOf('.lu, .sidebar'))
const UI_NAMES: ReadonlySet<string> = new Set(['--surface', '--surface-2', '--accent', '--focus', '--danger', '--info'])

/** The declaration of a token as its sheet writes it, or an error: a token a page reads and the sheet no longer has would leave it without a colour. */
function declaration(name: string): string {
  const found = new RegExp(`(?<![\\w-])${name}:\\s*([^;]+);`).exec(UI_NAMES.has(name) ? UI_BLOCK : NEW_BLOCK)
  if (!found) throw new Error(`page tokens: no token ${name}`)
  return `${name}:${found[1]!.trim()};`
}

/** A rule that sets these tokens on `selector`. */
export const pageTokens = (selector: string, names: readonly string[]): string => `${selector}{${names.map(declaration).join('')}}`
