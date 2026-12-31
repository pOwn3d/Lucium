// The command window of the annotated share has no rendering test in the project (its script runs at load, against a DOM): this one checks what can break
// silently between its files. Every element the script reads by id must be in the page (a missing one throws at start), and every translation key the two
// windows use must be in the catalogue. Contract: the page and the scripts are read as data (the ids and the keys they name, the notice hidden in the page),
// not matched on the wording of a line: the script runs at load against the page, which no test here can give it.

import { describe, expect, it } from 'vitest'
import commandHtml from './window-share-command.html?raw'
import commandScript from './window-share-command.ts?raw'
import viewScript from './window-share-view.ts?raw'
import { fr } from '@shared/i18n-fr'
import { PAGE_COLORS } from '@shared/page-annotate'
import { DRAW_COLORS } from '@shared/window-share-draw'

/** The ids the script reads: `$('id')` and `$<Type>('id')`. */
function idsRead(script: string): string[] {
  return [...script.matchAll(/\$(?:<[^>]+>)?\('([^']+)'\)/g)].map((match) => match[1]!)
}

describe('the command window', () => {
  it('has in its page every element its script reads by id', () => {
    const ids = new Set([...commandHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!))
    const read = idsRead(commandScript)
    expect(read.length).toBeGreaterThan(20)
    expect(read.filter((id) => !ids.has(id))).toEqual([])
  })

  it('has a header the hand drags (the window has no title bar), with its close button, which stays a button', () => {
    const rules = rulesOf(commandHtml)
    const head = rules.filter(({ selector }) => selector === '.ws-head').map(({ body }) => body).join(';')
    const buttons = rules.find(({ selector }) => selector === '.ws-head button')
    expect(head).toMatch(/-webkit-app-region:\s*drag/)
    expect(buttons?.body).toMatch(/-webkit-app-region:\s*no-drag/)
    expect(commandHtml).toMatch(/<header class="ws-head">[\s\S]*id="window-share-close"[\s\S]*<\/header>/)
  })

  // § 8.3: no native drop-down in the interface. The list of the windows is the drawn one (ui/select-dom.ts), built by the script into its host.
  it('holds the list of the windows in the drawn drop-down, not in a native select', () => {
    expect(commandHtml).not.toMatch(/<select\b/i)
    expect(commandHtml).toMatch(/id="window-share-windows-host"/)
    expect(commandScript).toContain("from './ui/select-dom'")
    expect(commandScript).toMatch(/createDomSelect\(\{[^}]*labelledBy: 'window-share-label'/)
    expect(commandScript).not.toMatch(/HTMLSelectElement|new Option\(/)
  })

  it('shows the notice of the source in its page, hidden until it is needed', () => {
    expect(commandHtml).toMatch(/id="window-share-notice"[^>]*\shidden/)
  })
})

/** The rules of the page's own stylesheet, as selector and declarations. */
function rulesOf(html: string): Array<{ selector: string; body: string }> {
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '')
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: match[1]!.trim(), body: match[2]! }))
}

describe('the annotation palette (design handoff § 14: a popover of 280 px; its sheet before a share; controls of 26 px at least, text of 12 px at least)', () => {
  const rules = rulesOf(commandHtml)
  /** The pixel sizes a declaration gives, read through the type tokens of the new interface. */
  const TYPE: Record<string, number> = { '--t-etiquette': 11, '--t-aide': 12, '--t-texte': 13, '--t-dialogue': 15, '--t-xs': 11, '--t-s': 12, '--t-m': 13, '--t-l': 15 }
  const sizes = (body: string, property: RegExp): number[] =>
    [...body.matchAll(new RegExp(`(?:^|[;\\s])(?:${property.source})\\s*:\\s*([^;]+)`, 'g'))].flatMap((match) => {
      const value = match[1]!
      const token = /var\((--[a-z-]+)\)/.exec(value)
      if (token) return [TYPE[token[1]!] ?? Number.NaN]
      const px = /(\d+(?:\.\d+)?)px/.exec(value)
      return px ? [Number(px[1])] : []
    })

  it('is drawn inside the new interface, where its tokens are read', () => {
    expect(commandHtml).toMatch(/<body class="[^"]*\blu\b[^"]*">/)
    expect(commandScript).toContain("import './ui/ui.css'")
  })

  it('writes no text under 12 px', () => {
    const small = rules.flatMap(({ selector, body }) => sizes(body, /font-size|font/).filter((px) => !(px >= 12)).map((px) => `${selector}: ${px}`))
    expect(rules.length).toBeGreaterThan(20)
    expect(small).toEqual([])
  })

  it('draws no control under 26 px high', () => {
    const controls = rules.filter(({ selector }) => /button|select|\.ws-swatch|\.ws-width\b|\.ws-check\b/.test(selector) && !/:hover|:active|:disabled|\[aria-pressed|span/.test(selector))
    expect(controls.length).toBeGreaterThan(6)
    const low = controls.flatMap(({ selector, body }) => sizes(body, /min-height|height/).filter((px) => px < 26).map((px) => `${selector}: ${px}`))
    expect(low).toEqual([])
  })
})

describe('the button that stops the share', () => {
  it('is the danger button of the table of buttons: filled, not a red outline', () => {
    const stop = rulesOf(commandHtml).find(({ selector }) => selector === ".ws-primary[data-action='stop']")?.body ?? ''
    expect(stop).toMatch(/background:\s*var\(--danger\);/)
    expect(stop).toMatch(/(^|[\s;])color:\s*var\(--sur-danger\);/)
    expect(stop).not.toContain('box-shadow')
  })
})

describe('the palette of the two drawings', () => {
  it('is the same for a shared window and for the annotation of a page, black included', () => {
    expect(DRAW_COLORS).toEqual(PAGE_COLORS)
    expect(DRAW_COLORS).toContain('#1b1a24')
  })
})

describe('the translation keys of the two windows', () => {
  it('exist in the French catalogue', () => {
    const keys = new Set(Object.keys(fr))
    // Every literal key of the two scripts, including the ones picked by a condition (t(pass ? 'a' : 'b')).
    const used = [...new Set([commandScript, viewScript].join('\n').match(/'window-share\.[^']+'/g) ?? [])].map((key) => key.slice(1, -1))
    expect(used.length).toBeGreaterThan(30)
    expect(used.filter((key) => !keys.has(key))).toEqual([])
  })
})

// The field of a text is made by the script of the view at run time: what a key does in it is the shared rule's to say (it leaves Return and Escape to
// the input method while a text is composed), and the view must not decide on the key by itself again.
describe('the field of a text in the view', () => {
  it('asks the shared rule what a key does, and reads no key on its own', () => {
    const field = /function openText\([\s\S]*?\n}\n/.exec(viewScript)?.[0] ?? ''
    expect(field).toContain('textKeyOutcome(event)')
    expect(field).not.toMatch(/event\.key\b/)
  })
})
