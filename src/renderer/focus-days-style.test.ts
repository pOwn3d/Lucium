// The days of the focus slot are a multiple choice (aria-pressed): a day that is on takes the same relief as the chosen button of a preset (aria-checked),
// and the hover leaves it alone.

import { describe, expect, it } from 'vitest'
import css from './settings-presets.css?raw'

const selectorsOf = (declaration: RegExp): string[] =>
  [...css.matchAll(/^([^\n{]*\.preset-buttons > button[^{\n]*)\{([^}]*)\}/gm)].filter((m) => declaration.test(m[2]!)).map((m) => m[1]!)

describe('the pressed day of the focus slot', () => {
  it('has the relief of the chosen preset', () => {
    const relief = selectorsOf(/box-shadow: inset 0 0 0 1px var\(--ligne\);/).join()
    expect(relief).toContain("button[aria-checked='true']")
    expect(relief).toContain("button[aria-pressed='true']")
  })

  it('keeps it under the pointer', () => {
    const hover = css.split('\n').find((line) => line.startsWith('.preset-buttons > button:hover'))!
    expect(hover).toContain("[aria-pressed='true']")
    expect(hover).toContain("[aria-checked='true']")
  })
})

describe('the days while the schedule is off', () => {
  it('keep their text readable instead of fading with the general disabled opacity', () => {
    const rule = css.split('\n').find((line) => line.startsWith('.preset-buttons > button:disabled {')) ?? ''
    expect(rule).toContain('opacity: 1')
    expect(rule).toContain('color: var(--text-2)')
  })
})
