// The engine checks run at night on a real Mac, with its pointer wherever the person left it. A floating sidebar that comes up under that
// pointer is told the pointer entered it (renderer/App.tsx) and stays: the check of its closing must first take the window away from it.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(join(__dirname, 'smoke.ts'), 'utf8')

describe('the engine check of the floating sidebar leaving', () => {
  const opens = source.indexOf("check('the pointer at the left edge slides the sidebar over the page'")
  const closes = source.indexOf("check('and it slides away when the pointer leaves'")
  const before = source.slice(source.lastIndexOf('sidebarVisible: false', opens), source.lastIndexOf('browser.hotEdge(true)', opens))

  it('moves the window off the real pointer before the sidebar comes up', () => {
    expect(before).toMatch(/screen\.getCursorScreenPoint\(\)/)
    expect(before).toMatch(/win\.setPosition\(/)
  })

  it('puts the window back once the sidebar is gone', () => {
    expect(source.slice(closes, source.indexOf('sidebarVisible: true', closes))).toMatch(/win\.setPosition\(home\.x, home\.y\)/)
  })
})
