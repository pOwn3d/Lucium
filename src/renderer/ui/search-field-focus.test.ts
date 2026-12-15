// The focus of SearchField belongs to its rounded container (`.lu-search:focus-within`), not to a square ring on the input: `.lu :focus-visible` of
// ui.css once beat `.lu-search input { outline: 0 }` and drew a second blue ring. The cascade is computed here, as in find-bar-focus.test.ts.

import { describe, expect, it } from 'vitest'
import uiSheet from './ui.css?raw'

type Node = { tag: string; classes: string[]; focusVisible?: boolean; focusWithin?: boolean }

const stripped = uiSheet.replace(/\/\*[\s\S]*?\*\//g, '')
const rulesOf = (css: string) =>
  [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].flatMap((m, index) =>
    m[1]!.split(',').map((selector) => ({ selector: selector.trim(), body: m[2]!, index }))
  )

const compound = (text: string, node: Node): boolean => {
  const parts = text.match(/^([a-z][\w-]*)?((?:[.:][\w-]+)*)$/)
  if (!parts) return false
  if (parts[1] && parts[1] !== node.tag) return false
  for (const piece of parts[2]!.match(/[.:][\w-]+/g) ?? []) {
    if (piece.startsWith('.')) {
      if (!node.classes.includes(piece.slice(1))) return false
    } else if (piece === ':focus-visible') {
      if (!node.focusVisible) return false
    } else if (piece === ':focus-within') {
      if (!node.focusWithin) return false
    } else return false
  }
  return true
}

const weightOf = (selector: string) => [
  (selector.match(/\.[\w-]+/g) ?? []).length + (selector.match(/:[\w-]+/g) ?? []).length,
  (selector.replace(/[.:][\w-]+/g, ' ').match(/(?:^|\s)[a-z][\w-]*/g) ?? []).length
]

/** The outline value that wins for the last node of the chain (descendant combinators only), or null when no rule sets one. */
const winningOutline = (chain: Node[], rules: ReturnType<typeof rulesOf>) => {
  let winner: { value: string; weight: number[]; index: number } | null = null
  for (const rule of rules) {
    const declared = rule.body.match(/(?:^|;)\s*outline\s*:\s*([^;]+)/)?.[1]?.trim()
    if (declared === undefined) continue
    const steps = rule.selector.split(/\s+/)
    if (!compound(steps[steps.length - 1]!, chain[chain.length - 1]!)) continue
    let position = chain.length - 2
    let matched = true
    for (let step = steps.length - 2; step >= 0; step--) {
      while (position >= 0 && !compound(steps[step]!, chain[position]!)) position--
      if (position < 0) { matched = false; break }
      position--
    }
    if (!matched) continue
    const weight = weightOf(rule.selector)
    const beats = !winner || weight[0]! > winner.weight[0]! || (weight[0] === winner.weight[0] && (weight[1]! > winner.weight[1]! || (weight[1] === winner.weight[1] && rule.index > winner.index)))
    if (beats) winner = { value: declared, weight, index: rule.index }
  }
  return winner
}

describe('the outline that wins on the focused input of SearchField', () => {
  const rules = rulesOf(stripped)
  const container: Node = { tag: 'span', classes: ['lu', 'lu-search'], focusWithin: true }
  const input: Node = { tag: 'input', classes: [], focusVisible: true }

  it('is none on the input', () => {
    expect(winningOutline([container, input], rules)?.value).toBe('0')
  })

  it('would be the ring of `.lu :focus-visible` without the rule of the search field', () => {
    const withoutFix = rules.filter((rule) => rule.selector !== '.lu-search input:focus-visible')
    expect(winningOutline([container, input], withoutFix)?.value).toMatch(/solid var\(--focus\)/)
  })

  it('keeps the outline of the container, which carries the focus (and forced colours)', () => {
    expect(winningOutline([container], rules)?.value).toMatch(/2px solid var\(--accent\)/)
  })
})
