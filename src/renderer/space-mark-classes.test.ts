// The class a caller gives to SpaceMark lands on the picture or the letters of the space itself. A class that a stylesheet styles for something else
// (« footer ») dressed the picture as the foot of the sidebar: 48 px high with 8 px of padding, in a tile of 22 px. Only the engine checks saw it.

import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const here = new URL('./', import.meta.url)
const files = readdirSync(here, { recursive: true, encoding: 'utf8' })
const read = (name: string): string => readFileSync(new URL(name, here), 'utf8')

/** Every class written on a <SpaceMark />. */
const markClasses = [...new Set(files.filter((name) => name.endsWith('.tsx')).flatMap((name) => [...read(name).matchAll(/<SpaceMark\b[^>]*?\bclassName="([^"]+)"/g)].flatMap((match) => match[1]!.split(' '))))]

/** The compounds of every selector of every stylesheet: what stands between two combinators, without what a :not() or :has() holds. */
const compounds = files
  .filter((name) => name.endsWith('.css'))
  .flatMap((name) => {
    const css = read(name).replace(/\/\*[\s\S]*?\*\//g, '')
    return [...css.matchAll(/([^{};]+)\{/g)].flatMap((match) =>
      match[1]!
        .replace(/\((?:[^()]|\([^()]*\))*\)/g, '')
        .split(/[,\s>+~]+/)
        .map((compound) => ({ file: name, compound }))
    )
  })

/** A rule written for the mark: it names the picture or the letters with the class, or the class says it is a mark's. */
const forTheMark = (compound: string): boolean => /\.space-(image|letter)\b|\.space-color-mark\b/.test(compound)

describe('the classes given to SpaceMark', () => {
  it('are read from the callers', () => {
    expect(markClasses).toContain('header')
    expect(markClasses.length).toBeGreaterThan(4)
  })

  it('are styled by no stylesheet for anything but the mark itself', () => {
    const borrowed = compounds.filter(({ compound }) => !forTheMark(compound) && markClasses.some((name) => new RegExp(`\\.${name}(?![\\w-])`).test(compound)))
    expect(borrowed).toEqual([])
  })

  // What smoke-spaces2.ts reads in a real window: the tile of the footer and what stands in it.
  it('keep a tile of 22 px in the footer, with a picture of 20 px in it', () => {
    expect(read('sidebar.css')).toContain('width: var(--space-tile, 22px); height: var(--space-tile, 22px)')
    expect(read('space-image.css')).toContain('.sidebar .space-tile .space-image { width: 20px; height: 20px; }')
  })
})
