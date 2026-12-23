// A disabled button of the Settings stays readable: its text reaches 4.5:1 on its own opaque ground, read from the rules themselves, in both schemes and
// with « Increase contrast ». It is told apart by the lack of colour and of hover, not by text that fades (decision of the project lead, 22 December 2026).

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import settingsCss from './settings.css?raw'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

const BASE = '.settings-window .button:disabled'
const RULES = {
  plain: [BASE],
  primary: [BASE, '.settings-window .button.primary:disabled'],
  'task manager danger': [BASE, '.task-actions .button.danger:disabled']
}

/** The declarations of the rules named, the later one winning, as the cascade reads them for this button. */
function declarations(css: string, selectors: string[]): Map<string, string> {
  const merged = new Map<string, string>()
  for (const selector of selectors) {
    const start = css.indexOf(`\n${selector} {`)
    if (start < 0) throw new Error(`no rule « ${selector} » in settings.css`)
    const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
    for (const part of body.split(';')) {
      const [name, ...value] = part.split(':')
      if (value.length) merged.set(name!.trim().replace('background-color', 'background'), value.join(':').trim())
    }
  }
  return merged
}

const CONTEXTS = (['light', 'dark'] as const).flatMap((scheme) => ([false, 'forced'] as const).map((contrast) => ({ scheme, contrast })))

function ratio(css: string, selectors: string[], scheme: Scheme, contrast: false | 'forced'): number {
  const rule = declarations(css, selectors)
  const values = tokenValues([tokensCss, rolesCss], { scheme, hue: 222, contrast })
  const ground = colorOf(values, rule.get('background')!, scheme)
  expect(ground.a, `${selectors.at(-1)} has an opaque ground`).toBe(1)
  return contrastRatio(colorOf(values, rule.get('color')!, scheme), ground)
}

describe.each(Object.entries(RULES))('the disabled %s button of the Settings', (_name, selectors) => {
  it.each(CONTEXTS)('reads at 4.5:1 or more on an opaque ground ($scheme, contrast $contrast)', ({ scheme, contrast }) => {
    expect(ratio(settingsCss, selectors, scheme, contrast)).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
