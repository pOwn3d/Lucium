// The focus of the find bar belongs to the rounded pill (`.fb-field:focus-within`), not to a rectangular outline: that square blue ring on the field was
// ugly on a rounded pill. Forced colours drop shadows, so the outline stays there (and only there) to keep the focus visible.

import { describe, expect, it } from 'vitest'
import sheet from './find-bar.css?raw'
import uiSheet from './ui/ui.css?raw'

const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const forced = code.match(/@media \(forced-colors: active\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/)?.[1] ?? ''
const normal = code.replace(forced, '')
const bodyOf = (css: string, selector: string) => css.match(new RegExp(`${selector.replace(/[.:()]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

describe('the focus of the find bar field', () => {
  it('is drawn on the pill by a border and a halo from tokens, with no outline', () => {
    const body = bodyOf(normal, '.fb-field:focus-within')
    expect(body).toMatch(/border-color:\s*var\(--accent\)/)
    expect(body).toMatch(/box-shadow:[^;]*var\(--accent-doux\)/)
    expect(normal).not.toMatch(/\.fb-field[^{]*\{[^}]*outline:\s*[^;0n]/)
  })

  it('keeps an outline in forced colours, in system colours', () => {
    expect(bodyOf(forced, '.fb-field:focus-within')).toMatch(/outline:\s*2px solid Highlight/)
    expect(bodyOf(forced, '.fb-field.none')).toMatch(/outline:\s*2px solid CanvasText/)
  })

  it('keeps the miss in the danger colour, and writes no colour of its own', () => {
    expect(bodyOf(normal, '.fb-field.none')).toMatch(/border-color:\s*var\(--danger\)/)
    expect(normal).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i)
  })
})

// What the browser draws on the focused field is the result of the cascade over the sheets of the panel (ui.css, then find-bar.css, in the order Panels.tsx
// imports them), not of one sheet: `.lu :focus-visible` of ui.css once beat `.fb-input { outline: 0 }` and drew the square ring. The weights are computed here.
describe('the outline that wins on the focused field of the find bar', () => {
  type Node = { tag: string; classes: string[]; attrs?: Record<string, string>; focusVisible?: boolean; focusWithin?: boolean }
  const blocksOut = (css: string) => {
    let out = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/g, '')
    for (let at = out.search(/@[a-z-]+[^{;]*\{/); at !== -1; at = out.search(/@[a-z-]+[^{;]*\{/)) {
      let depth = 0
      let end = out.indexOf('{', at)
      for (; end < out.length; end++) {
        if (out[end] === '{') depth++
        else if (out[end] === '}' && --depth === 0) break
      }
      out = out.slice(0, at) + out.slice(end + 1)
    }
    return out
  }
  const rulesOf = (css: string, sheet: number) =>
    [...blocksOut(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m, index) =>
      m[1]!.split(',').map((selector) => ({ selector: selector.trim(), body: m[2]!, sheet, index }))
    )
  const compound = (text: string, node: Node): boolean | null => {
    const parts = text.match(/^([a-z][\w-]*)?((?:[.:][\w-]+|\[[^\]]*\])*)$/)
    if (!parts) return null
    if (parts[1] && parts[1] !== node.tag) return false
    for (const piece of parts[2]!.match(/[.:][\w-]+|\[[^\]]*\]/g) ?? []) {
      if (piece.startsWith('.')) {
        if (!node.classes.includes(piece.slice(1))) return false
      } else if (piece === ':focus-visible') {
        if (!node.focusVisible) return false
      } else if (piece === ':focus-within') {
        if (!node.focusWithin) return false
      } else if (piece.startsWith('[')) {
        const [, name, value] = piece.match(/^\[([\w-]+)(?:=['"]?([^'"\]]*)['"]?)?\]$/) ?? []
        if (!name || node.attrs?.[name] === undefined || (value !== undefined && node.attrs[name] !== value)) return false
      } else return null
    }
    return true
  }
  const weightOf = (selector: string): [number, number, number] => [
    0,
    (selector.match(/\.[\w-]+/g) ?? []).length + (selector.match(/:[\w-]+/g) ?? []).length,
    (selector.replace(/[.:][\w-]+/g, ' ').match(/(?:^|\s)[a-z][\w-]*/g) ?? []).length
  ]
  /** The outline value that wins for the last node of the chain, or null when no rule sets one. A rule with an outline whose selector this matcher cannot read fails the test. */
  const winningOutline = (chain: Node[], rules: ReturnType<typeof rulesOf>) => {
    let winner: { value: string; weight: number[]; sheet: number; index: number } | null = null
    for (const rule of rules) {
      const declared = rule.body.match(/(?:^|;)\s*outline\s*:\s*([^;]+)/)?.[1]?.trim()
      if (declared === undefined) continue
      const steps = rule.selector.split(/\s+/)
      const target = chain[chain.length - 1]!
      // A selector this reader does not understand is only ignored when a class of its last step is not on the target: otherwise the test says so.
      const readable = steps.every((step) => !/[>+~()]/.test(step) && compound(step, { tag: '', classes: [], attrs: {} }) !== null)
      if (!readable) {
        const lastClasses = steps[steps.length - 1]!.match(/\.[\w-]+/g) ?? []
        expect(lastClasses.some((c) => !target.classes.includes(c.slice(1))), `selector this test cannot read: ${rule.selector}`).toBe(true)
        continue
      }
      // Descendant combinators only: the last step is the target, the others match ancestors in order.
      const last = compound(steps[steps.length - 1]!, target)
      if (last !== true) continue
      let position = chain.length - 2
      let matched = true
      for (let step = steps.length - 2; step >= 0; step--) {
        while (position >= 0 && compound(steps[step]!, chain[position]!) !== true) position--
        if (position < 0) { matched = false; break }
        position--
      }
      if (!matched) continue
      const weight = weightOf(rule.selector)
      const beats = !winner || weight[1]! > winner.weight[1]! || (weight[1] === winner.weight[1] && (weight[2]! > winner.weight[2]! || (weight[2] === winner.weight[2] && (rule.sheet > winner.sheet || (rule.sheet === winner.sheet && rule.index > winner.index)))))
      if (beats) winner = { value: declared, weight, sheet: rule.sheet, index: rule.index }
    }
    return winner
  }
  const rules = [...rulesOf(uiSheet, 0), ...rulesOf(sheet, 1)]
  const host: Node = { tag: 'div', classes: ['fb-host'] }
  const bar: Node = { tag: 'div', classes: ['fb', 'lu'] }
  const pill = (none: boolean): Node => ({ tag: 'span', classes: none ? ['fb-field', 'none'] : ['fb-field'], focusWithin: true })
  const field = (none: boolean): Node => ({ tag: 'input', classes: ['fb-input'], attrs: none ? { 'aria-invalid': 'true' } : {}, focusVisible: true })

  it('is none on the field, typing or not, found or not', () => {
    for (const none of [false, true]) {
      const won = winningOutline([host, bar, pill(none), field(none)], rules)
      expect(won?.value, 'the field must have no outline of its own').toBe('0')
    }
  })

  it('would be the ring of `.lu :focus-visible` without the rule of the find bar', () => {
    const withoutFix = rules.filter((rule) => rule.selector !== '.fb .fb-input:focus-visible')
    expect(winningOutline([host, bar, pill(false), field(false)], withoutFix)?.value).toMatch(/solid var\(--focus\)/)
  })

  it('puts no outline on the pill itself outside forced colours', () => {
    expect(winningOutline([host, bar, pill(false)], rules)).toBeNull()
    expect(winningOutline([host, bar, pill(true)], rules)).toBeNull()
  })
})
