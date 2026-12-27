// The floating bar of the reader (mockup T05): the settings of the reading (font, size of the text, width of the column, background),
// how far the reader has got, and a way out, on a bar at the foot of the article and a line at the top of the page. The choices are kept from one article to the next
// (reader-mode.ts keeps them for the session). Pure here: the choices and their checks, the markup, the style and the script of the page, and what the page tells the shell.
//
// The page is the reader's cover (reader.ts): its policy forbids every script but the one a nonce names, so the pill only exists with that nonce. The page tells the
// shell by setting its title to `<nonce>:<message>` (the shell hears `page-title-updated`): the nonce is drawn for the document and is known to this script only, so a title
// the article itself brings (the first one the shell hears) is never taken for a message.

import { escapeHtml } from './error-pages'
import { t, tp, type MessageKey } from './i18n'
import { pageTokens } from './page-tokens'
import { READER_BUILTIN_COLOURS, cleanReaderTheme, isReaderThemeId, isReaderThemeRef, type ReaderBuiltinId, type ReaderTheme, type ReaderThemeChange, type ReaderThemeRef } from './reader-theme'
import { READER_THEME_STYLE, readerThemeScript, type ReaderThemeState } from './reader-theme-panel'

/** `readable` is a stack of faces the system already has (wide letters, open shapes); no font file is shipped. `mono` is offered by a theme only. */
export const READER_FONTS = ['serif', 'sans', 'readable', 'mono'] as const
export const READER_WIDTHS = ['narrow', 'normal', 'wide'] as const
/** Line height, letter spacing and word spacing: three steps each, the first being the reader's own. */
export const READER_LEVELS = ['normal', 'wide', 'wider'] as const
/** How many lines stay lit around the pointer (0: the focus is off). */
export const READER_FOCUS = [0, 1, 3, 5] as const
/** Steps of 2 px around the 20 px of the text. */
export const READER_SIZE_MIN = -2
export const READER_SIZE_MAX = 3

export interface ReaderPrefs {
  font: (typeof READER_FONTS)[number]
  size: number
  width: (typeof READER_WIDTHS)[number]
  /** `auto` follows the system (light or dark), as the reader always did. */
  theme: ReaderThemeRef
  lineHeight: (typeof READER_LEVELS)[number]
  letters: (typeof READER_LEVELS)[number]
  words: (typeof READER_LEVELS)[number]
  focus: (typeof READER_FOCUS)[number]
}

export const DEFAULT_READER_PREFS: ReaderPrefs = { font: 'serif', size: 0, width: 'normal', theme: 'auto', lineHeight: 'normal', letters: 'normal', words: 'normal', focus: 0 }
/** What the assisted-reading button sets (readable font, airy lines, wider letters and words), and what it gives back when pressed again. */
export const ASSISTED_READER_PREFS = { font: 'readable', lineHeight: 'wider', letters: 'wide', words: 'wide' } as const

const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === 'string' && (list as readonly string[]).includes(value)

/** The choices as the page reports them, or null when it is not exactly that: nothing is guessed from a message. */
export function parseReaderPrefs(raw: unknown): ReaderPrefs | null {
  if (typeof raw !== 'object' || raw === null) return null
  const p = raw as Record<string, unknown>
  if (!oneOf(READER_FONTS, p['font']) || !oneOf(READER_WIDTHS, p['width']) || !isReaderThemeRef(p['theme'])) return null
  if (!oneOf(READER_LEVELS, p['lineHeight']) || !oneOf(READER_LEVELS, p['letters']) || !oneOf(READER_LEVELS, p['words'])) return null
  const focus = READER_FOCUS.find((f) => f === p['focus'])
  if (focus === undefined) return null
  const size = p['size']
  if (typeof size !== 'number' || !Number.isInteger(size) || size < READER_SIZE_MIN || size > READER_SIZE_MAX) return null
  return { font: p['font'], size, width: p['width'], theme: p['theme'], lineHeight: p['lineHeight'], letters: p['letters'], words: p['words'], focus }
}

export type ReaderMessage =
  | { kind: 'prefs'; prefs: ReaderPrefs }
  | { kind: 'quit' }
  | { kind: 'read'; /** How far the article is scrolled, 0 to 1. */ share: number }
  /** A popover or a sheet of the page is open or not: while it is, Escape is the page's. */
  | { kind: 'panel'; open: boolean }
  | { kind: 'theme'; change: ReaderThemeChange; open: boolean }

/** A theme of the person to keep or to delete, checked like anything a page sends; null for anything else. */
function themeMessage(body: string): ReaderMessage | null {
  const raw: unknown = JSON.parse(body)
  if (typeof raw !== 'object' || raw === null) return null
  const { save, use, delete: gone, open } = raw as Record<string, unknown>
  if (typeof open !== 'boolean') return null
  if (isReaderThemeId(gone)) return { kind: 'theme', change: { kind: 'delete', id: gone }, open }
  const theme = cleanReaderTheme(save)
  return theme && typeof use === 'boolean' ? { kind: 'theme', change: { kind: 'save', theme, use }, open } : null
}

/** What a title of the page says to the shell: only `<nonce>:quit`, `<nonce>:read:<share>`, `<nonce>:panel:0|1`, `<nonce>:theme:<JSON>` or `<nonce>:<the choices as JSON>`; any other title (the article's own, a wrong nonce, broken JSON) is not a message. */
export function readerMessage(title: string, nonce: string): ReaderMessage | null {
  const prefix = `${nonce}:`
  if (!title.startsWith(prefix)) return null
  const body = title.slice(prefix.length)
  if (body === 'quit') return { kind: 'quit' }
  if (body.startsWith('read:')) {
    const share = body.length > 5 ? Number(body.slice(5)) : Number.NaN
    return share >= 0 && share <= 1 ? { kind: 'read', share } : null
  }
  if (body === 'panel:0' || body === 'panel:1') return { kind: 'panel', open: body === 'panel:1' }
  try {
    if (body.startsWith('theme:')) return themeMessage(body.slice(6))
    const prefs = parseReaderPrefs(JSON.parse(body))
    return prefs ? { kind: 'prefs', prefs } : null
  } catch {
    return null
  }
}

/**
 * The choices a reader opens with: those kept from the article before, under the theme the profile chose (`chosen`; undefined where no choice is
 * kept, as in a private window). A theme of the person brings its font and width; leaving one gives the reader's own back.
 */
export function readerOpeningPrefs(remembered: ReaderPrefs, themes: readonly ReaderTheme[], chosen: ReaderThemeRef | undefined): ReaderPrefs {
  const ref = chosen ?? (remembered.theme.startsWith('u:') && !themes.some((t) => `u:${t.id}` === remembered.theme) ? 'auto' : remembered.theme)
  if (ref === remembered.theme) return remembered
  const theme = themes.find((t) => `u:${t.id}` === ref)
  if (theme) return { ...remembered, theme: ref, font: theme.font, width: theme.width, size: 0, lineHeight: 'normal' }
  return remembered.theme.startsWith('u:') ? { ...remembered, theme: ref, font: 'serif', width: 'normal', size: 0, lineHeight: 'normal' } : { ...remembered, theme: ref }
}

/** The attributes of `<html>` that carry the choices: the style of the page reads them. */
export const readerRootAttributes = (prefs: ReaderPrefs): string => ` data-font="${prefs.font}" data-width="${prefs.width}" data-theme="${prefs.theme}" data-lh="${prefs.lineHeight}" data-ls="${prefs.letters}" data-ws="${prefs.words}" data-focus="${prefs.focus}" style="--step:${prefs.size}"`

const GLYPH = 'viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'

/** The width of the column for each choice, as the style of the page draws it (the normal one is reader.ts's). */
const READER_COLUMN_PX = { narrow: 560, normal: 680, wide: 860 } as const

const chevron = `<svg ${GLYPH} class="chev"><path d="m7 10 5 5 5-5"/></svg>`
const PALETTE = `<svg ${GLYPH}><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.8 2-1.700 0-1.400-1.200-1.600-1.200-2.700 0-.8.700-1.400 1.600-1.400H17a4 4 0 0 0 4-4c0-4.600-4-8.200-9-8.200Z"/><path d="M7.500 11.500h.01M10 7.500h.01M14.500 7.500h.01"/></svg>`
const TARGET = `<svg ${GLYPH}><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>`

/**
 * The bar, its two panels (« Texte » and « Focus de ligne », closed) and the line of progress. The buttons say what they are by their text or their
 * `aria-label`; `aria-pressed` and the values follow the choices (the script keeps them so).
 */
export function readerPillMarkup(prefs: ReaderPrefs): string {
  const pressed = (on: boolean): string => ` aria-pressed="${on}"`
  const label = (key: MessageKey): string => escapeHtml(t(key))
  const font = (v: ReaderPrefs['font'], name: MessageKey, text: MessageKey): string =>
    `<button type="button" data-k="font" data-v="${v}"${v === 'sans' ? '' : ` class="${v}"`}${pressed(prefs.font === v)} aria-label="${label(name)}" title="${label(name)}">${label(text)}</button>`
  // A row of the panel « Texte »: its name, one step less, the value the script writes, one step more.
  const stepper = (k: 'size' | 'lineHeight' | 'width' | 'letters' | 'words', name: MessageKey, less = t('reader.moins', { label: t(name) }), more = t('reader.plus', { label: t(name) })): string => {
    const step = (s: -1 | 1, text: string): string => `<button type="button" data-k="${k}" data-s="${s}" class="st" aria-label="${escapeHtml(text)}" title="${escapeHtml(text)}">${s < 0 ? '−' : '+'}</button>`
    return `<div class="rpp-row"><span class="rpp-k">${label(name)}</span>${step(-1, less)}<span class="rpp-val" data-val="${k}" role="status"></span>${step(1, more)}</div>`
  }
  const lines = (n: number): string => `<button type="button" data-k="focus" data-v="${n}"${pressed(prefs.focus === n)}>${n === 0 ? label('reader.focus-aucun') : escapeHtml(tp('reader.focus-lignes', n))}</button>`
  const opener = (name: 'text' | 'focus', inner: string, cls = ''): string => `<button type="button" data-k="drawer" data-v="${name}"${cls} aria-haspopup="dialog" aria-expanded="false">${inner}</button>`
  const assisted = (Object.keys(ASSISTED_READER_PREFS) as (keyof typeof ASSISTED_READER_PREFS)[]).every((k) => prefs[k] === ASSISTED_READER_PREFS[k])
  return (
    `<div class="rbar" aria-hidden="true"></div><div class="rfocus" aria-hidden="true"><i class="rf-top"></i><i class="rf-bot"></i></div>` +
    `<div class="rth rpp" data-drawer="text" role="dialog" aria-label="${label('reader.texte-bouton')}" hidden>` +
    `<h2>${label('reader.texte-bouton')}</h2>` +
    `<span class="rpp-k">${label('reader.theme-police')}</span>` +
    `<span class="rth-seg" role="group" aria-label="${label('reader.theme-police')}">` +
    font('serif', 'reader.police-avec-empattements', 'reader.police-courte-empattements') +
    font('sans', 'reader.police-sans-empattement', 'reader.police-courte-sans') +
    font('readable', 'reader.police-lisible', 'reader.police-courte-lisible') +
    `</span>` +
    stepper('size', 'reader.theme-taille', t('reader.reduire-le-texte'), t('reader.agrandir-le-texte')) +
    stepper('lineHeight', 'reader.reglage-interligne') +
    stepper('width', 'reader.reglage-largeur') +
    stepper('letters', 'reader.reglage-lettres') +
    stepper('words', 'reader.reglage-mots') +
    `<button type="button" data-k="assist" class="rpp-check"${pressed(assisted)}>${label('reader.lecture-assistee-case')}</button>` +
    `</div>` +
    `<div class="rth rpp" data-drawer="focus" role="dialog" aria-label="${label('reader.focus-bouton')}" hidden>` +
    `<h2>${label('reader.focus-bouton')}</h2>` +
    `<span class="rth-seg" role="group" aria-label="${label('reader.focus-bouton')}">${READER_FOCUS.map(lines).join('')}</span>` +
    `</div>` +
    `<div class="rp" role="toolbar" aria-label="${label('reader.reglages-de-lecture')}">` +
    opener('text', `<span aria-hidden="true">Aa</span>${label('reader.texte-bouton')}${chevron}`) +
    `<button type="button" data-k="themes" class="themes" aria-haspopup="dialog" aria-expanded="false" title="${label('reader.theme-titre')}">${PALETTE}${label('reader.theme-bouton')}${chevron}</button>` +
    opener('focus', `${TARGET}${label('reader.focus-bouton')}`, pressed(prefs.focus !== 0)) +
    `<span class="rp-hint" aria-hidden="true"></span>` +
    // The key that leaves is in the tooltip, not stuck to the word.
    `<button type="button" data-k="quit" class="quit" title="${escapeHtml(t('reader.quitter-touche', { key: t('cmd.echap') }))}" aria-keyshortcuts="Escape">${label('reader.quitter')}</button>` +
    `</div>`
  )
}

const builtin = (id: ReaderBuiltinId): { bg: string; fg: string; link: string } => READER_BUILTIN_COLOURS[id]

/** The look of the choices (the themes, the fonts, the widths, the size) and of the pill. The colours are the reader's own, like the rest of its page. */
export const READER_PILL_STYLE = `
html[data-theme=light]{color-scheme:light;--bg:${builtin('light').bg};--fg:${builtin('light').fg};--muted:#707070;--line:#dcdcd6;--link:${builtin('light').link};--quote:#c9c9c2;--code:#efefea}
html[data-theme=sepia]{color-scheme:light;--bg:${builtin('sepia').bg};--fg:${builtin('sepia').fg};--muted:#6a5c46;--line:#d9cdb0;--link:${builtin('sepia').link};--quote:#c9b996;--code:#ebe0c6}
html[data-theme=night]{color-scheme:dark;--bg:${builtin('night').bg};--fg:${builtin('night').fg};--muted:#9a9aa5;--line:#38383b;--link:${builtin('night').link};--quote:#4a4a4e;--code:#2a2a2d}
html[data-theme=contrast]{color-scheme:dark;--bg:${builtin('contrast').bg};--fg:${builtin('contrast').fg};--muted:#b4b4bb;--line:#6f6f76;--link:${builtin('contrast').link};--quote:#8a8a92;--code:#141414}
html[data-theme=gray]{color-scheme:light;--bg:${builtin('gray').bg};--fg:${builtin('gray').fg};--muted:#505055;--line:#c4c4c9;--link:${builtin('gray').link};--quote:#b4b4b9;--code:#dddde1}
body{line-height:var(--tlh,1.65)}
html[data-font=mono] body{font-family:ui-monospace,Menlo,Consolas,monospace}
html[data-font=readable] body{font-family:Verdana,Tahoma,"Trebuchet MS",system-ui,sans-serif}
html[data-lh=wide] body{line-height:1.9}html[data-lh=wider] body{line-height:2.25}
html[data-ls=wide] body{letter-spacing:.05em}html[data-ls=wider] body{letter-spacing:.1em}
html[data-ws=wide] body{word-spacing:.16em}html[data-ws=wider] body{word-spacing:.32em}
html[data-focus="0"] .rfocus{display:none}
.rfocus i{position:fixed;left:0;width:100%;background:rgb(0 0 0/.55);pointer-events:none;z-index:1}
.rf-top{top:0;height:var(--fy1,0)}.rf-bot{top:var(--fy2,100%);bottom:0}
@media (prefers-reduced-motion:no-preference){.rfocus i{transition:height .08s linear,top .08s linear}}
html[data-font=sans] body{font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif}
html[data-width=narrow] main{max-width:560px}
html[data-width=wide] main{max-width:860px}
body{font-size:calc(var(--tsize,20px) + var(--step,0) * 2px)}
.rbar{position:fixed;left:0;top:0;width:100%;height:3px;background:var(--link);transform:scaleX(0);transform-origin:left;z-index:2}
${pageTokens('.rp', ['--surface', '--surface-2', '--accent', '--texte', '--texte-2', '--ligne', '--accent-doux', '--survol'])}
${READER_THEME_STYLE}
.rp{color-scheme:light dark;position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2;box-sizing:border-box;display:flex;align-items:center;gap:4px;width:max-content;min-width:min(470px,calc(100% - 24px));max-width:calc(100% - 24px);overflow-x:auto;padding:8px;border-radius:12px;background:var(--surface);box-shadow:0 12px 32px rgb(0 0 0/.18),0 0 0 1px var(--ligne);color:var(--texte);font:13px/1 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;letter-spacing:normal;word-spacing:normal;white-space:nowrap}
.rp button{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 9px;border:0;border-radius:8px;background:transparent;color:var(--texte);font:inherit;font-weight:500;cursor:pointer}
.rp button:hover{background:var(--survol)}
.rp button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.rp button[aria-pressed=true],.rp button[aria-expanded=true]{background:var(--accent-doux);color:var(--accent)}
.rp svg.chev{width:12px;height:12px}
.rp-hint{margin-left:auto;padding:0 8px;border-left:1px solid var(--ligne);color:var(--texte-2);font-size:12px;line-height:20px;font-variant-numeric:tabular-nums}
.rp button.quit{height:28px;padding:0 12px;background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--ligne);color:var(--texte)}
.rpp{left:50%;bottom:72px;transform:translateX(-50%);width:min(260px,calc(100% - 24px));max-height:calc(100% - 90px);overflow:auto;padding:14px}
.rpp[hidden]{display:none}
.rpp .rpp-k{color:var(--texte-2)}
.rpp .rth-seg{display:flex;margin:6px 0 10px}
.rpp .rth-seg button{flex:1;white-space:nowrap}
.rpp .rth-seg button.serif{font-family:Georgia,serif}
.rpp .rth-seg button.readable{font-family:Verdana,Tahoma,sans-serif}
.rpp-row{display:flex;align-items:center;min-height:30px}
.rpp-row .rpp-k{flex:1}
.rth button.st{width:28px;height:28px;border-radius:6px}
.rth button.st:hover{background:var(--survol)}
.rpp-val{width:80px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums}
.rth button.rpp-check{display:flex;align-items:center;gap:8px;margin-top:8px;padding:0;text-align:left}
.rpp-check::before{content:"";flex:none;width:12px;height:12px;border-radius:3px;box-shadow:inset 0 0 0 1px var(--texte-2)}
.rpp-check[aria-pressed=true]::before{content:"✓";background:var(--accent);box-shadow:none;color:var(--surface);font:600 10px/12px system-ui;text-align:center}
`

/**
 * The script of the page. It applies a choice at once (the attributes of `<html>` and the pressed buttons), tells the shell the new choices or the wish to leave
 * (a title that begins with the nonce), and follows the scroll for the line and the figure of progress. `hintText` has `{percent}` in it.
 */
export function readerPillScript(nonce: string, prefs: ReaderPrefs, hintText: string, themeState: ReaderThemeState = { themes: [], editable: false }): string {
  return `(function () {
  'use strict';
  const NONCE = ${JSON.stringify(nonce)};
  const HINT = ${JSON.stringify(hintText)};
  const root = document.documentElement;
  const pill = document.querySelector('.rp');
  const bar = document.querySelector('.rbar');
  const hint = document.querySelector('.rp-hint');
  if (!pill || !bar || !hint) return;
  const focusBox = document.querySelector('.rfocus');
  const LEVELS = ${JSON.stringify(READER_LEVELS)};
  const FOCUS = ${JSON.stringify(READER_FOCUS)};
  const ASSISTED = ${JSON.stringify(ASSISTED_READER_PREFS)};
  const OFF = ${JSON.stringify({ font: DEFAULT_READER_PREFS.font, lineHeight: 'normal', letters: 'normal', words: 'normal' })};
  const WIDTHS = ${JSON.stringify(READER_WIDTHS)};
  const COLUMNS = ${JSON.stringify(READER_COLUMN_PX)};
  const LEVEL_NAMES = ${JSON.stringify([t('reader.niveau-normal'), t('reader.niveau-large'), t('reader.niveau-tres-large')]).replace(/</g, '\\u003c')};
  const PIXELS = ${JSON.stringify(t('reader.valeur-pixels', { value: '{value}' })).replace(/</g, '\\u003c')};
  const LINE_HEIGHTS = { wide: 1.9, wider: 2.25 };
  const drawers = Array.from(document.querySelectorAll('.rpp'));
  const boxes = [pill].concat(drawers);
  let drawer = null;
  let prefs = ${JSON.stringify(prefs)};
  let pointerY = null;
  const send = (text) => { document.title = NONCE + ':' + text; };
  const apply = () => {
    // The theme being made shows alone, without the reader's own steps over it; the choices are not touched.
    const shown = draft ? Object.assign({}, prefs, { font: draft.font, width: draft.width, size: 0, lineHeight: 'normal', theme: 'u:' + draft.id }) : prefs;
    root.dataset.font = shown.font;
    root.dataset.width = shown.width;
    root.dataset.theme = shown.theme;
    root.dataset.lh = shown.lineHeight;
    root.dataset.ls = shown.letters;
    root.dataset.ws = shown.words;
    root.dataset.focus = String(shown.focus);
    root.style.setProperty('--step', String(shown.size));
    paint();
    for (const box of boxes) {
      for (const button of box.querySelectorAll('[data-k]')) {
        const k = button.dataset.k;
        if (k === 'font') button.setAttribute('aria-pressed', String(prefs.font === button.dataset.v));
        else if (k === 'focus') button.setAttribute('aria-pressed', String(String(prefs.focus) === button.dataset.v));
        else if (k === 'drawer' && button.dataset.v === 'focus') button.setAttribute('aria-pressed', String(prefs.focus !== 0));
        else if (k === 'assist') button.setAttribute('aria-pressed', String(Object.keys(ASSISTED).every((key) => prefs[key] === ASSISTED[key])));
      }
    }
    values(shown);
    lightLines();
  };
  // The lines kept lit: a band of N lines around the pointer (the middle of the window until it moves); the rest of the window is dimmed.
  const lightLines = () => {
    if (!focusBox || prefs.focus === 0) return;
    const line = parseFloat(getComputedStyle(document.body).lineHeight) || 32;
    const band = line * prefs.focus;
    const centre = pointerY === null ? root.clientHeight / 2 : pointerY;
    const top = Math.max(0, Math.min(root.clientHeight - band, centre - band / 2));
    root.style.setProperty('--fy1', top + 'px');
    root.style.setProperty('--fy2', (top + band) + 'px');
  };
  // What each row of the text panel says, for the page as it is drawn (a theme being made included).
  const values = (shown) => {
    const theme = draft || own(shown.theme);
    const say = {
      size: PIXELS.replace('{value}', String((theme ? theme.size : 20) + shown.size * 2)),
      lineHeight: number.format(LINE_HEIGHTS[shown.lineHeight] || (theme ? theme.lineHeight : 1.65)),
      width: PIXELS.replace('{value}', String(COLUMNS[shown.width])),
      letters: LEVEL_NAMES[LEVELS.indexOf(shown.letters)],
      words: LEVEL_NAMES[LEVELS.indexOf(shown.words)]
    };
    for (const box of drawers) for (const node of box.querySelectorAll('[data-val]')) node.textContent = say[node.dataset.val];
  };
  const openerOf = (name) => pill.querySelector('[data-k="drawer"][data-v="' + name + '"]');
  const closeDrawer = () => {
    if (!drawer) return;
    drawer.hidden = true;
    openerOf(drawer.dataset.drawer).setAttribute('aria-expanded', 'false');
    drawer = null;
  };
  const toggleDrawer = (name) => {
    const again = drawer && drawer.dataset.drawer === name;
    closeDrawer();
    if (!again) {
      closeSheet();
      closePopover();
      drawer = drawers.find((box) => box.dataset.drawer === name) || null;
      if (drawer) {
        drawer.hidden = false;
        openerOf(name).setAttribute('aria-expanded', 'true');
        const first = drawer.querySelector('[aria-pressed="true"]') || drawer.querySelector('button');
        if (first) first.focus();
      }
    }
    tellPanel();
  };
  // One step along a list, stopping at its ends.
  const along = (list, value, step) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(value) + step))];
  addEventListener('pointermove', (event) => { pointerY = event.clientY; lightLines(); }, { passive: true });
  const onClick = (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-k]') : null;
    if (!button) return;
    const k = button.dataset.k;
    if (k === 'quit') { send('quit'); return; }
    if (k === 'themes') { closeDrawer(); togglePopover(); return; }
    if (k === 'drawer') { toggleDrawer(button.dataset.v); return; }
    const step = Number(button.dataset.s);
    if (k === 'size') prefs = Object.assign({}, prefs, { size: Math.max(${READER_SIZE_MIN}, Math.min(${READER_SIZE_MAX}, prefs.size + step)) });
    else if (k === 'width') prefs = Object.assign({}, prefs, { width: along(WIDTHS, prefs.width, step) });
    else if (k === 'lineHeight' || k === 'letters' || k === 'words') prefs = Object.assign({}, prefs, { [k]: along(LEVELS, prefs[k], step) });
    else if (k === 'focus') prefs = Object.assign({}, prefs, { focus: FOCUS.find((n) => String(n) === button.dataset.v) });
    else if (k === 'assist') prefs = Object.assign({}, prefs, Object.keys(ASSISTED).every((key) => prefs[key] === ASSISTED[key]) ? OFF : ASSISTED);
    else prefs = Object.assign({}, prefs, { [k]: button.dataset.v });
    apply();
    send(JSON.stringify(prefs));
  };
  for (const box of boxes) box.addEventListener('click', onClick);
  document.addEventListener('pointerdown', (event) => {
    if (drawer && !drawer.contains(event.target) && !pill.contains(event.target)) { closeDrawer(); tellPanel(); }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !drawer) return;
    event.preventDefault();
    const open = openerOf(drawer.dataset.drawer);
    closeDrawer();
    if (open) open.focus();
    tellPanel();
  });
  const progress = () => {
    const room = root.scrollHeight - root.clientHeight;
    const done = room > 0 ? Math.min(1, Math.max(0, root.scrollTop / room)) : 1;
    bar.style.transform = 'scaleX(' + done + ')';
    hint.textContent = HINT.replace('{percent}', String(Math.round(done * 100)));
  };
  let told = 0;
  // For the reading list: once the scrolling stops. An article that does not scroll says nothing.
  const tell = () => {
    clearTimeout(told);
    told = setTimeout(() => {
      const room = root.scrollHeight - root.clientHeight;
      if (room <= 0) return;
      const done = Math.min(1, Math.max(0, root.scrollTop / room));
      send('read:' + done);
    }, 600);
  };
  addEventListener('scroll', () => { progress(); tell(); }, { passive: true });
  addEventListener('resize', () => { progress(); lightLines(); });
${readerThemeScript(themeState)}
  apply();
  progress();
})();`
}
