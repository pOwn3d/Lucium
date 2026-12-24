// The frame every error page is drawn in (design handoff § 10, mockups T04, T04b, T04c): a column of 520 px, a pill with its icon that says the family of
// the failure, the title, the address in monospace, what follows it, the actions (a main button, secondary ones), then under a line what is folded
// (« Plus d'options », the technical details). The colours are the design tokens (src/renderer/tokens.css), inlined: the page lives in the document of
// the failed load, where no stylesheet of the application can be reached.
//
//   errorFrame({ tone: 'neutral', label: 'Hors ligne', icon: errorIcon('offline'), title: '…', address: url, content: '<p>…</p>', actions: errorButton(href, 'Réessayer') })
//
// Class names that the engine checks find their targets through: `a.button` (the main action) and `a.proceed` (the discreet, risky one).

import tokensCss from '../renderer/tokens.css?raw'
import { escapeHtml } from './html-escape'
import { errorIcon } from './error-page-icons'
import { pageTokens } from './page-tokens'

export type ErrorTone = 'danger' | 'warn' | 'neutral' | 'accent'

export const ERROR_TONES: readonly ErrorTone[] = ['danger', 'warn', 'neutral', 'accent']

export interface ErrorFrame {
  /** The family of the failure, as a colour: red for what protects (an unsafe connection), amber for an address or a site, grey for the network, accent for what was blocked on purpose. */
  tone: ErrorTone
  /** The words of the pill: the family of the failure, so that the colour is never the only sign. Plain text. Not used with `tile`. */
  label?: string
  /** A large icon in a tinted square in place of the pill (certificate, crash): the title says what happened. */
  tile?: boolean
  /** The status the site answered, written before the label. */
  code?: number
  /** An SVG (`errorIcon`, `currentColor`), decorative: the label says what happened. */
  icon: string
  /** Plain text: escaped here. */
  title: string
  /** The address that failed, in monospace. Plain text. */
  address?: string
  /** HTML that the caller built, drawn before the address: by default the globe. */
  favicon?: string
  /** HTML that the caller built and escaped: the paragraphs, the hints, the technical code. */
  content: string
  /** HTML that the caller built: the buttons (see `errorButton`). */
  actions: string
  /** HTML that the caller built, right under the actions, before the line. */
  below?: string
  /** HTML that the caller built, under a line: what is folded (see `errorMore`, `errorDetails`). */
  after?: string
}

export const escapeText = escapeHtml

/**
 * A button of the page: a link the engine answers (the page has no script). `proceed` is the text one, in the colour of danger, for what leaves the safe
 * path. `focus`: the button takes the focus, so that ↵ presses it; only for one that leaves nothing behind (try again, go back).
 */
export function errorButton(href: string, label: string, className: 'button' | 'proceed' | 'quiet' | 'link' = 'button', focus = false): string {
  return `<a class="${className}" href="${escapeText(href)}"${focus ? ' autofocus' : ''}>${escapeText(label)}</a>`
}

/** The head of a folded part: the chevron is drawn, never typed. */
const summary = (label: string): string => `<summary>${errorIcon('chevron', 16)}<span>${escapeText(label)}</span></summary>`

/** « Plus d'options »: the links of lesser use, folded (a `<details>`: the page has no script). Nothing when there is none. */
export function errorMore(label: string, inner: string): string {
  return inner === '' ? '' : `<details class="more">${summary(label)}<div>${inner}</div></details>`
}

/** « Détails techniques », or what else is read on demand. */
export function errorDetails(label: string, inner: string): string {
  return `<details>${summary(label)}<div>${inner}</div></details>`
}

/** « Avancé »: a framed fold for what leads off the safe path and what is technical. */
export function errorAdvanced(label: string, inner: string): string {
  return `<details class="advanced">${summary(label)}<div>${inner}</div></details>`
}

export function errorFrame({ tone, label = '', code, tile = false, icon, title, address, favicon, content, actions, below = '', after = '' }: ErrorFrame): string {
  const head = tile ? `<div class="ep-tile ${tone}">${icon}</div>` : `<div class="ep-pill ${tone}">${icon}<span>${code === undefined ? '' : `<b>${code}</b> · `}${escapeText(label)}</span></div>`
  const line = address === undefined ? '' : `<p class="ep-addr">${favicon ?? errorIcon('globe', 16)}<span>${escapeText(address)}</span></p>`
  return `${head}<h1>${escapeText(title)}</h1>${line}${content}<div class="actions">${actions}</div>${below}${after ? `<div class="folds">${after}</div>` : ''}`
}

const FRAME_STYLE = `
html,body{margin:0;min-height:100%;background:var(--fenetre);color:var(--texte);font:var(--t-m)/1.45 var(--font)}
body{display:flex;align-items:flex-start;justify-content:center;min-height:100vh}
main{box-sizing:border-box;width:100%;max-width:calc(520px + 2 * var(--sp-5));padding:min(110px,12vh) var(--sp-5) var(--sp-5)}
.ep-pill{display:inline-flex;align-items:center;gap:var(--sp-1);min-height:26px;margin:0 0 var(--sp-3);padding:0 var(--sp-3);border-radius:999px;font-weight:var(--w-semibold)}
.ep-pill svg{width:12px;height:12px}
.ep-pill.neutral{background:var(--surface-2);color:var(--texte-2)}
.ep-pill.warn{background:var(--attention-doux);color:var(--attention)}
.ep-pill.danger{background:var(--danger-doux);color:var(--danger)}
.ep-pill.accent{background:var(--accent-doux);color:var(--accent)}
h1{margin:0;font-size:var(--t-2xl);font-weight:var(--w-semibold);line-height:1.25;overflow-wrap:anywhere}
.ep-addr{display:flex;align-items:center;gap:var(--sp-2);margin:var(--sp-2) 0 0;color:var(--texte-2);font:var(--t-s)/1.4 var(--mono);overflow-wrap:anywhere;user-select:text}
.ep-addr svg{flex:none;width:16px;height:16px}
.ep-fav{display:inline-grid;place-items:center;flex:none;width:16px;height:16px;border-radius:var(--sp-1);background:var(--accent-doux);color:var(--accent);font-size:var(--t-xs);font-weight:var(--w-semibold)}
p{margin:var(--sp-4) 0 0;line-height:1.5}
ul{margin:var(--sp-2) 0 0;padding-left:var(--sp-5);line-height:1.6;color:var(--texte-2)}
.code{font:var(--t-s)/1.4 var(--mono);color:var(--texte-3);user-select:text}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2);margin-top:var(--sp-4)}
a{color:var(--accent)}
a.button,a.quiet,a.proceed{display:inline-flex;align-items:center;min-height:28px;padding:0 var(--sp-3);border-radius:var(--r-s);text-decoration:none;font-weight:500}
a.button{background:var(--accent);color:var(--sur-accent);font-weight:var(--w-semibold)}
a.quiet{background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--ligne);color:var(--texte)}
a.button:hover,a.quiet:hover,a.proceed:hover{background-image:linear-gradient(var(--survol),var(--survol))}
a.proceed{padding:0 var(--sp-2);margin-left:calc(-1 * var(--sp-2));color:var(--danger)}
a:focus-visible,summary:focus-visible{outline:var(--focus-width) solid var(--accent);outline-offset:2px}
details{color:var(--texte-2)}summary{display:flex;align-items:center;gap:var(--sp-2);list-style:none;cursor:default}
summary::-webkit-details-marker{display:none}
summary svg{flex:none;width:16px;height:16px}
details[open]>summary svg{transform:rotate(90deg)}
.ep-tile{display:inline-grid;place-items:center;width:44px;height:44px;margin:0 0 var(--sp-3);border-radius:12px}
.ep-tile.danger{background:var(--danger-doux);color:var(--danger)}
.ep-tile.neutral{background:var(--surface-2);color:var(--texte-2)}
.ep-note{display:flex;align-items:center;gap:var(--sp-2);margin-top:var(--sp-3);padding:var(--sp-2) var(--sp-3);border-radius:var(--r-s);background:var(--danger-doux);color:var(--danger)}
.ep-note svg{flex:none}
.ep-advice{color:var(--texte-2)}
details.advanced{margin-top:var(--sp-5);padding:0 var(--sp-3);border-radius:var(--r-s);box-shadow:inset 0 0 0 1px var(--ligne)}
details.advanced>summary{min-height:36px;color:var(--texte);font-weight:var(--w-semibold)}
details.advanced>div>p{margin:0}
.folds{margin-top:var(--sp-4);padding-top:var(--sp-2);border-top:1px solid var(--ligne)}
.folds summary{min-height:30px;color:var(--texte);font-weight:500}
details>div{display:flex;flex-direction:column;align-items:flex-start;gap:var(--sp-2);padding:var(--sp-1) 0 var(--sp-2) var(--sp-5)}
details>div>.code{margin:0}
dl{display:grid;grid-template-columns:max-content 1fr;gap:3px var(--sp-3);margin:0}dt{color:var(--texte-2)}dd{margin:0;color:var(--texte);word-break:break-all;user-select:text}
`

/** The tokens of the new interface the frame reads, and no other: the page must not grow. Set on `html`, where they are over the old ones of `:root`. */
const NEW_TOKENS = pageTokens('html', ['--fenetre', '--ligne', '--texte', '--texte-2', '--texte-3', '--survol', '--sur-accent', '--accent-doux', '--attention', '--attention-doux', '--danger-doux', '--surface-2', '--accent', '--danger'])

/** The tokens, without their comments and indentation: what is put into the page. */
// The block of the new interface (the one that opens with its own comment) stays out: what the frame reads of it is picked above, and the page must not grow.
const TOKENS = tokensCss
  .replace(/\/\* ==== The tokens of the new interface[\s\S]*?(?=\/\* The parts that do not follow the system)/, '')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};])\s*/g, '$1')

/** The stylesheet of an error page: the design tokens, then the frame. */
export const ERROR_PAGE_STYLE = `${TOKENS}${NEW_TOKENS}${FRAME_STYLE.replace(/\n/g, '')}`
