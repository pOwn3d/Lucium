// What a system changes to the text (system-text.css): the font Lucium ships for Linux, the darker second ink of Windows at 100 %. Every page that takes
// the tokens takes it too.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

describe('the interface font of Linux', () => {
  it('is linked after the tokens by every page of the interface', () => {
    const pages = readdirSync(__dirname).filter((file) => file.endsWith('.html') && read(file).includes('href="./tokens.css"'))
    expect(pages.length).toBeGreaterThan(10)
    for (const page of pages) expect(read(page), page).toMatch(/href="\.\/tokens\.css" ?\/>\s*<link rel="stylesheet" href="\.\/system-text\.css" \/>/)
  })

  it('is a file Lucium ships, asked for on Linux alone', () => {
    const css = read('system-text.css')
    expect(() => readFileSync(join(__dirname, '../../resources/fonts/inter.woff2'))).not.toThrow()
    expect(css).toContain("url('../../resources/fonts/inter.woff2')")
    expect(css).toMatch(/:root\[data-platform='linux'\] \{\s*--font: 'Lucium Interface'/)
  })
})

describe('the second ink of Windows at 100 %', () => {
  it('is darker in the light scheme only, and gives way to a request for more contrast', () => {
    const css = read('tokens.css')
    expect(css).toContain('@media (resolution: 1dppx) and (not (prefers-contrast: more))')
    expect(css).toMatch(/:root\[data-platform='win32'\]:not\(\[data-contrast='more'\]\) \{\s*--texte-3: light-dark\(#4A4757, #A9A7B7\);\s*--text-3: light-dark\(#4A4757, #A9A7B7\);/)
  })
})
