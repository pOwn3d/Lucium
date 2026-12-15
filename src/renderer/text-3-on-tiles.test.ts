// `--text-3` (the help and meta grey, `--text-muted`) is 4.5:1 on the surfaces only. On a hovered or pressed tile it is 4.48 and 4.02 (light), 3.64 and 2.95
// (dark): too pale for text (TOKEN_PAIRS holds the numbers, as glyph pairs). A rule that sets it as the `color` of text on `--tile-hover` or `--tile-active`, in
// the same rule, is refused here: that text takes `--text-2`. A colour that comes from a parent is out of reach of this reading.

import { describe, expect, it } from 'vitest'

const sheets = {
  ...(import.meta.glob('./*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>),
  ...(import.meta.glob('./templates/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>),
  ...(import.meta.glob('./ui/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
}

/** The selectors of the rules that write a `--text-3` colour over a hovered or pressed tile. */
function paleOnTile(css: string): string[] {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const found: string[] = []
  for (const [, selector, body] of bare.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const text = /(?:^|[;\s])color:\s*var\(--(?:text-3|text-muted)\)/.test(body ?? '')
    const tile = /background(?:-color)?:[^;]*var\(--tile-(?:hover|active)\)/.test(body ?? '')
    if (text && tile) found.push((selector ?? '').trim())
  }
  return found
}

describe('--text-3 as text', () => {
  it('is not set over --tile-hover or --tile-active by any stylesheet', () => {
    const lines = Object.entries(sheets).flatMap(([name, css]) => paleOnTile(css).map((selector) => `${name}: ${selector}`))
    expect(lines).toEqual([])
  })

  it('reads the rules it is about', () => {
    expect(paleOnTile('.a { color: var(--text-3); background: var(--tile-hover); }')).toEqual(['.a'])
    expect(paleOnTile('@media (x) { .b:hover { background-color: var(--tile-active); color: var(--text-muted) } }')).toEqual(['.b:hover'])
    expect(paleOnTile('.c { color: var(--text-2); background: var(--tile-hover); }')).toEqual([])
    expect(paleOnTile('.d { border-color: var(--text-3); background: var(--tile-hover); }')).toEqual([])
    expect(paleOnTile('.e { color: var(--text-3); background: var(--tile); }')).toEqual([])
    expect(Object.keys(sheets).length).toBeGreaterThan(50)
  })
})
