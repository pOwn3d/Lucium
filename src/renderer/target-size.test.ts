// The size of the targets (WCAG 2.5.8, AA: 24 × 24 CSS px at least), measured on the rules of the sheets: the controls that docs/accessibilite.md listed under
// 24 px reach it, without moving the layout (the extra height of a link-button is taken back by a negative margin). The controls that sit inside a sentence
// stay exempt by the norm itself (an inline target); the ones named here are the controls that stand alone.

import { describe, expect, it } from 'vitest'
import boosts from './boosts-editor.css?raw'
import findBar from './find-bar.css?raw'
import findReplace from './find-replace.css?raw'
import littleSheet from './little.css?raw'
import styles from './styles.css?raw'
import annotate from './annotate.css?raw'
import passwords from './passwords.css?raw'
import settingsSheet from './settings.css?raw'

const MIN = 24

const rulesOf = (sheet: string) => [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ selector: r[1]!.trim().replace(/\s+/g, ' '), body: r[2]!.trim() }))

/** The px value of a property in the rule `selector` of the sheet (the last declaration wins). */
function px(sheet: string, selector: string, property: string): number {
  const rule = rulesOf(sheet).find((r) => r.selector === selector)
  expect(rule, `${selector} is in the sheet`).toBeDefined()
  const found = [...rule!.body.matchAll(new RegExp(`(?<![-\\w])${property}\\s*:\\s*(-?[\\d.]+)px`, 'g'))].at(-1)
  expect(found, `${selector} sets ${property}`).toBeDefined()
  return Number(found![1])
}

describe('targets of 24 × 24 px', () => {
  it('the search fields of the find bars are 24 px tall', () => {
    expect(px(findBar, '.fb-input', 'height')).toBeGreaterThanOrEqual(MIN)
    expect(px(findReplace, '.fr-input', 'height')).toBeGreaterThanOrEqual(MIN)
  })

  it('the field of the mini window is 24 px tall', () => {
    expect(px(littleSheet, '.lp-input', 'height')).toBeGreaterThanOrEqual(MIN)
  })

  it('the second handle of the contrast pad of the Tweak editor is 24 px', () => {
    expect(px(boosts, '.bx-thumb.second', 'width')).toBeGreaterThanOrEqual(MIN)
    expect(px(boosts, '.bx-thumb.second', 'height')).toBeGreaterThanOrEqual(MIN)
  })

  it('a link-button is 24 px tall and wide, and its negative margin gives back the room so that the rows keep their height', () => {
    expect(px(styles, '.link-button', 'min-height')).toBeGreaterThanOrEqual(MIN)
    expect(px(styles, '.link-button', 'min-width')).toBeGreaterThanOrEqual(MIN)
    // 12 px text: a normal line is about 14 px, so (24 - 14) / 2 = 5 px come off each side.
    expect(px(styles, '.link-button', 'margin-block')).toBe(-5)
  })

  // Rows that were measured (rendered, before and after) to keep their height are named here. A rule that redefines the margin of a link-button anywhere
  // else must keep its vertical margin on purpose, as these three do: the 24 px target must not make its row taller.
  it('the rows whose own rule redefined the margin keep their height: the capture note, the shortcut notice and the passwords tabs', () => {
    expect(px(annotate, '.annotate-note .annotate-continue', 'margin')).toBe(-5)
    expect(px(settingsSheet, '.shortcuts-notice .link-button', 'margin-top')).toBe(3)
    expect(px(passwords, '.passwords .passwords-tabs .link-button', 'margin-block')).toBe(-4)
  })

  // The link of this note wraps under its 16 px line: taking 5 px off each side would leave a 14 px line, and the page of the profiles 1 px shorter.
  it('the link under the list of the profiles keeps the 16 px line of its note', () => {
    expect(px(settingsSheet, '.profiles-features .link-button', 'margin-block')).toBe(-4)
  })
})
