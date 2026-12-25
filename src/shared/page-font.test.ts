import { describe, expect, it } from 'vitest'
import { cleanPageFont, cleanPageFontExceptions, PAGE_FONT_EXCEPTIONS_MAX, PAGE_FONTS, pageFontCss } from './page-font'
import { createInitialState, reduce } from './sidebar'

const ctx = { now: 1_000, newId: ((n) => () => `id${++n}`)(0) }
const on = { pageFont: 'verdana', pageFontExceptions: ['keep.test'] }

describe('the font imposed on the pages', () => {
  it('gives a page the chosen font, and nothing while off or on an excepted site', () => {
    expect(pageFontCss(on, 'https://other.test/a')).toContain('font-family: Verdana, Geneva, sans-serif !important')
    expect(pageFontCss(on, 'https://keep.test/a')).toBe('')
    expect(pageFontCss(on, 'https://docs.keep.test/')).toBe('')
    expect(pageFontCss({ ...on, pageFont: '' }, 'https://other.test/')).toBe('')
  })

  it('leaves icon fonts and code alone', () => {
    const css = pageFontCss(on, 'https://other.test/')
    for (const skipped of [':not(i)', '[class*="icon" i]', '[class*="fa-" i]', '[class*="material-" i]', '[class*="symbol" i]', '[class*="glyph" i]', '[data-icon]', ':not(code)']) expect(css).toContain(skipped)
  })

  // The spans of a syntax colouring are inside the code, not the code itself: each would take the imposed font, and the fixed width would be lost.
  // Read on the selector: happy-dom does not apply a descendant inside `:not()`, Chromium does.
  it('leaves what is inside code alone too', () => {
    const css = pageFontCss(on, 'https://other.test/')
    for (const inside of [':not(pre *)', ':not(code *)', ':not(kbd *)', ':not(samp *)']) expect(css).toContain(inside)
  })

  it('offers system fonts only, and refuses any other value', () => {
    expect(PAGE_FONTS.every((font) => font.file === undefined)).toBe(true)
    expect(cleanPageFont('verdana')).toBe('verdana')
    for (const bad of ['inter', 'x; } body { display: none', 3, null]) expect(cleanPageFont(bad)).toBe('')
  })

  it('keeps valid hosts only, once each, within a bound', () => {
    expect(cleanPageFontExceptions(['https://Keep.test/x', 'keep.test', 'not a host', 7])).toEqual(['keep.test'])
    expect(cleanPageFontExceptions('keep.test')).toEqual([])
    expect(cleanPageFontExceptions(Array.from({ length: 200 }, (_, n) => `a${n}.test`))).toHaveLength(PAGE_FONT_EXCEPTIONS_MAX)
  })

  it('is off by default, and what the interface sends is cleaned by the reducer of the main process', () => {
    const state = createInitialState(ctx)
    expect([state.settings.pageFont, state.settings.pageFontExceptions]).toEqual(['', []])
    const next = reduce(state, { type: 'settings/update', patch: { pageFont: 'inter', pageFontExceptions: ['nope nope', 'ok.test'] } }, ctx)
    expect([next.settings.pageFont, next.settings.pageFontExceptions]).toEqual(['', ['ok.test']])
  })
})
