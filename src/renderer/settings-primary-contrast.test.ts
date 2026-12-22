// The primary button of Settings (settings.css) keeps a readable label at rest, under the pointer and pressed from the keyboard, in both schemes and at every hue
// (WCAG 1.4.3). The winning rule of each state is worked out from the sheet: the grey press of `.button:active` outweighed `.button.primary`.

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import settingsCss from './settings.css?raw'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

/** `pressed` is a press from the keyboard: `:active` without `:hover` (under the pointer, the hover rule of the primary already wins). */
type State = 'rest' | 'hover' | 'pressed'

/** The declaration that wins for an enabled primary button of Settings in a state: highest count of classes and pseudo-classes, then the last. */
function winner(css: string, state: State, property: 'color' | 'background'): string {
  const matching = state === 'pressed' ? [':active'] : state === 'hover' ? [':hover'] : []
  let best = { weight: -1, value: '' }
  for (const [, selector = '', body = ''] of css.matchAll(/^(\.settings-window \.button[^,{\n]*?)\s*\{([^}]*)\}/gm)) {
    const rest = selector.replace('.settings-window .button', '').replace(':not(:disabled)', '')
    const parts = rest.match(/[.:][\w-]+/g) ?? []
    if (/\s/.test(rest) || !parts.every((part) => part === '.primary' || matching.includes(part))) continue
    const value = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(body)?.[1]?.trim()
    const weight = parts.length + (selector.includes(':not(:disabled)') ? 1 : 0)
    if (value && weight >= best.weight) best = { weight, value }
  }
  // The --s-* names of the sheet stand for the tokens.
  return best.value.replace(/var\((--s-[\w-]+)\)/g, (_, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)![1]!)
}

function lowest(css: string, scheme: Scheme, state: State): number {
  let ratio = Infinity
  for (let hue = 0; hue < 360; hue++) {
    const values = tokenValues(tokensCss, { scheme, hue })
    ratio = Math.min(ratio, contrastRatio(colorOf(values, winner(css, state, 'color'), scheme), colorOf(values, winner(css, state, 'background'), scheme)))
  }
  return ratio
}

describe('the primary button of Settings', () => {
  it.each(['light', 'dark'] as const)('reads at 4.5:1 or more at rest, on hover and pressed from the keyboard, in the %s scheme', (scheme) => {
    for (const state of ['rest', 'hover', 'pressed'] as const) console.log(scheme, state, winner(settingsCss, state, 'color'), winner(settingsCss, state, 'background'), lowest(settingsCss, scheme, state))
    for (const state of ['rest', 'hover', 'pressed'] as const) expect(lowest(settingsCss, scheme, state), state).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
