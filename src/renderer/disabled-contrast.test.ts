// The colours measured on the captures (audit of 24 December 2026): a button that is off is still read, and the red of the light scheme reads on its pill.

import { describe, expect, it } from 'vitest'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import cookiesCss from './cookies.css?raw'
import findReplaceCss from './find-replace.css?raw'
import primitivesCss from './templates/primitives.css?raw'
import tokensCss from './tokens.css?raw'

/** The light and dark values of the first `light-dark` declaration of `name`. */
const token = (name: string): [string, string] => {
  const found = new RegExp(`--${name}: light-dark\\((#[0-9a-fA-F]{6}), (#[0-9a-fA-F]{6})\\)`).exec(tokensCss)
  expect(found, name).not.toBeNull()
  return [found![1]!, found![2]!]
}

describe('the words of a button that is off', () => {
  it('reach 4.5:1 on the ground of a sheet, in both schemes', () => {
    const [light, dark] = token('texte-desactive')
    expect(contrastRatio(light, '#ffffff')).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrastRatio(dark, '#2a2a33')).toBeGreaterThanOrEqual(AA_TEXT)
  })

  // `button:disabled { opacity: 0.35 }` (styles.css) is what made them unreadable (1.56:1): each rule takes the fade off.
  it('are not faded, and take that ink', () => {
    expect(primitivesCss).toMatch(/\.tk-btn:disabled \{ opacity: 1; background: var\(--surface\);[^}]*color: var\(--texte-desactive\);/)
    expect(findReplaceCss).toMatch(/\.fr-text:disabled \{ opacity: 1; color: var\(--texte-desactive\);/)
  })
})

describe('the red of the light scheme', () => {
  it('reads on the pill of a certificate and on the ground of the window', () => {
    const [light] = token('danger')
    expect(contrastRatio(light, '#fbe4e2')).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrastRatio(light, '#f5f4f8')).toBeGreaterThanOrEqual(AA_TEXT)
  })
})

// The browser's own placeholder colour (#757575) is 3.1:1 in the dark scheme: every field says its own.
describe('the hint of an empty field', () => {
  it('takes the second ink in the field of the cookies', () => {
    expect(cookiesCss).toMatch(/\.cookies \.cookies-draft::placeholder \{ color: var\(--texte-3\); opacity: 1; \}/)
  })
})
