import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CONTAINER_COLORS } from './containers'
import { applyDifferentiate, DIFFERENTIATE_ATTRIBUTE } from './differentiate'

const sheet = (name: string): string => readFileSync(fileURLToPath(new URL(`../renderer/${name}`, import.meta.url)), 'utf8')

/** WCAG relative luminance of a `#rgb` or `#rrggbb` colour. */
function luminance(hex: string): number {
  const digits = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : hex.slice(1).match(/../g)!
  const [r, g, b] = digits.map((d) => parseInt(d, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string): number => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)

describe('differentiate without colour', () => {
  it('puts the attribute on the root while the system asks, and takes it off otherwise', () => {
    const seen = new Map<string, string>()
    const root = { setAttribute: (name: string, value: string) => void seen.set(name, value), removeAttribute: (name: string) => void seen.delete(name) }
    applyDifferentiate(root, true)
    expect([...seen.keys()]).toEqual([DIFFERENTIATE_ATTRIBUTE])
    applyDifferentiate(root, false)
    expect(seen.size).toBe(0)
  })

  it.each([
    ['cookie-banner.css', '.tb-cookie-dot:not(.refused)'],
    ['resource-panel.css', '.rg-gauge.high:not(:focus-visible)'],
    ['resource-panel.css', '.rg-gauge.very-high:not(:focus-visible)'],
    ['sidebar.css', '.container-badge::after'],
    ['look-settings.css', ".accent-swatches button[aria-checked='true']"],
    ['annotate.css', '.annotate-swatch.on']
  ])('%s gives %s a shape or a sign, only while the setting is on', (file, selector) => {
    const rules = sheet(file).split('\n').filter((line) => line.startsWith(`:root[${DIFFERENTIATE_ATTRIBUTE}]`))
    expect(rules.some((line) => line.includes(`${selector} {`))).toBe(true)
  })

  // The letter is the only sign left without the colours: it has to be read on each of them, in both schemes (so its ink is a fixed colour).
  it('writes the letter of a container in an ink that reads on every container colour', () => {
    const rule = sheet('sidebar.css').split('\n').find((line) => line.startsWith(`:root[${DIFFERENTIATE_ATTRIBUTE}] .sidebar .container-badge {`))!
    const token = /[ {;]color: var\((--fixed-[0-9a-f]+)\);/.exec(rule)?.[1]
    expect(token, 'a fixed colour of palette.css').toBeDefined()
    const ink = new RegExp(`${token}: (#[0-9a-f]+);`).exec(sheet('palette.css'))![1]!
    for (const { id, hex } of CONTAINER_COLORS) expect(contrast(ink, hex), id).toBeGreaterThanOrEqual(4.5)
  })

  it('gives the badge of a container the letter its sheet draws', () => {
    expect(sheet('sidebar-icons.tsx')).toContain('data-initial=')
  })
})
