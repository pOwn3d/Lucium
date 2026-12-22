// The primary button of Settings (settings.css) keeps a readable label at rest, under the pointer and pressed from the keyboard, in both schemes, on the palette
// Settings loads (WCAG 1.4.3). The winning rule of each state is worked out from the sheet: the grey press of `.button:active` outweighed `.button.primary`.

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import settingsCss from './settings.css?raw'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

/** `pressed` is a press from the keyboard: `:active` without `:hover` (under the pointer, the hover rule of the primary already wins). */
type State = 'rest' | 'hover' | 'pressed'

/** The declaration that wins for an enabled primary button of Settings (with `extra` classes) in a state: most classes and pseudo-classes, then the last. */
function winner(css: string, state: State, property: 'color' | 'background', extra: readonly string[] = []): string {
  const states = state === 'pressed' ? [':active'] : state === 'hover' ? [':hover'] : []
  const has = ['.settings-window', '.pref-row', '.button', '.primary', ...extra, ...states]
  let best = { weight: -1, value: '' }
  for (const [, selector = '', body = ''] of css.matchAll(/^(\.(?:settings-window|pref-row) [^{\n]*?\.button[^{\n]*?)\s*\{([^}]*)\}/gm)) {
    // `:is(a, b)` weighs one and matches on either; `:not(:disabled)` weighs one and is true of an enabled button.
    const either = [...selector.matchAll(/:is\(([^)]*)\)/g)].map((found) => found[1]!.split(',').map((one) => one.trim()))
    const plain = selector.replace(/:is\([^)]*\)/g, '').replace(/:not\(:disabled\)/g, '')
    const parts = plain.match(/[.:][\w-]+/g) ?? []
    if (selector.includes(',') && either.length === 0) continue
    if (!parts.every((part) => has.includes(part)) || !either.every((list) => list.some((one) => has.includes(one)))) continue
    const value = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(body)?.[1]?.trim()
    const weight = parts.length + either.length + (selector.includes(':not(:disabled)') ? 1 : 0)
    if (value && weight >= best.weight) best = { weight, value }
  }
  // The --s-* names of the sheet stand for the tokens.
  return best.value.replace(/var\((--s-[\w-]+)\)/g, (_, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)![1]!)
}

function ratioOf(css: string, scheme: Scheme, state: State): number {
  // Settings loads roles.css after tokens.css: it gives the accent and its ink.
  const values = tokenValues([tokensCss, rolesCss], { scheme, hue: 222 })
  return contrastRatio(colorOf(values, winner(css, state, 'color'), scheme), colorOf(values, winner(css, state, 'background'), scheme))
}

describe('the primary button of Settings', () => {
  it.each(['light', 'dark'] as const)('reads at 4.5:1 or more at rest, on hover and pressed from the keyboard, in the %s scheme', (scheme) => {
    for (const state of ['rest', 'hover', 'pressed'] as const) console.log(scheme, state, winner(settingsCss, state, 'color'), winner(settingsCss, state, 'background'), ratioOf(settingsCss, scheme, state))
    for (const state of ['rest', 'hover', 'pressed'] as const) expect(ratioOf(settingsCss, scheme, state), state).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it.each(['rest', 'hover', 'pressed'] as const)('leaves « Effacer » of the page index red at %s', (state) => {
    expect(winner(settingsCss, state, 'background', ['.page-index-erase'])).toBe('var(--danger)')
  })
})
