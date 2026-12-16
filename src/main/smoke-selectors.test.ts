// The engine checks find the interface by its classes, and run at night: a class renamed or removed by a redesign only shows there. Read here on every
// pull request: each class a check queries is still written somewhere in the product, or is listed below as one that must stay gone.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..')

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ts|tsx|css|html)$/.test(file))
const read = (file: string): string => readFileSync(join(SRC, file), 'utf8')

const isCheck = (file: string): boolean => /(^|[\\/])smoke[^\\/]*$/.test(file)
const product = files.filter((file) => !isCheck(file) && !file.includes('.test.')).map(read).join('\n')

/** Classes a check asks for to see that they are not there any more. */
const GONE = new Set<string>([
  'cost-mark',
  'folder-arrow',
  'links-hero',
  'pad-count',
  'pk-round',
  'preset-arrow',
  'ready-arrow',
  'ready-theme',
  'settings-level',
  'sitedata-more',
  'space-clear'
])

/** The class names of the selectors written in the checks: a string that starts with a class, or one handed to a query. A name built at run time (`.a-${x}`) is not seen. */
function queriedClasses(source: string): string[] {
  const strings = source.matchAll(/(?:(?:querySelector(?:All)?|closest|matches)\(\s*['"`]|['"](?=\.[a-z]))([^'"`\n]*\.[a-z][^'"`\n]*)['"`]/g)
  return [...strings].flatMap((found) => [...found[1]!.matchAll(/\.([a-z][a-z0-9]*(?:-[a-z0-9]+)+)(?![-\w$])/g)].map((name) => name[1]!))
}

describe('the classes the engine checks look for', () => {
  const missing = new Set<string>()
  for (const file of files.filter((each) => isCheck(each) && !each.includes('.test.'))) {
    const source = read(file)
    // The classes of the test pages a check serves are its own, not the product's.
    const ownPage = [...source.matchAll(/(?:class="|className = ')([^"']+)/g)].flatMap((found) => found[1]!.split(' '))
    for (const name of queriedClasses(source)) {
      if (!ownPage.includes(name) && !new RegExp(`(?<![-\\w])${name}(?![-\\w])`).test(product)) missing.add(name)
    }
  }

  it('are all still written in the product, or listed as gone', () => {
    expect([...missing].filter((name) => !GONE.has(name)).sort()).toEqual([])
  })

  it('lists as gone only what is really gone and still asked for', () => {
    expect([...GONE].filter((name) => !missing.has(name))).toEqual([])
  })
})
