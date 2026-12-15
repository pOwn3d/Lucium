// The menus of the interface at their opening (spec § 20.4): no line chosen under the pointer, a width of 200 to 320 px that cuts nothing.

import { describe, expect, it } from 'vitest'
import uiSheet from './ui.css?raw'

const rule = (selector: string): string => new RegExp(`^${selector.replace(/[.[\]()*+?^$|]/g, '\\$&')} \\{([^}]*)\\}`, 'm').exec(uiSheet)?.[1] ?? ''

describe('a menu', () => {
  it('shows no line chosen when it opens under the pointer, unless the focus came from the keyboard', () => {
    const quiet = rule('.lu .lu-menu[data-quiet] .lu-menu-row:focus:not(:focus-visible)')
    expect(quiet).toContain('background: transparent')
    // A line in red keeps its colour (the fill only goes).
    expect(rule('.lu .lu-menu[data-quiet] .lu-menu-row.danger:focus:not(:focus-visible)')).toContain('color: var(--danger)')
  })

  it('is as wide as its longest line, between 200 and 320 px', () => {
    const menu = rule('.lu-menu')
    expect(menu).toContain('width: max-content')
    expect(menu).toContain('min-width: 200px')
    expect(menu).toContain('max-width: 320px')
  })
})
