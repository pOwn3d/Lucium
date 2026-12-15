// The panel of the site must end inside the window on a small screen (1024×768). The list used to have a height of its own, worked out from the
// window alone (100vh - 220px): with two lines of action tiles the card went past the bottom, its foot and its last rows out of reach. The card is
// now bounded as a whole and the list takes what is left.

import { describe, expect, it } from 'vitest'
import panelCss from './site-panel.css?raw'

/** The declarations of the rule written exactly with this selector. */
function rule(selector: string): string {
  const start = panelCss.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`site-panel.css has no rule "${selector}"`)
  return panelCss.slice(start, panelCss.indexOf('}', start))
}

describe('the height of the panel of the site', () => {
  it('bounds the whole card to the room under the top padding of its backdrop', () => {
    const top = Number(/padding:\s*(\d+)px/.exec(rule('body.overlay .backdrop.popover:not(.popover-left)'))![1])
    const taken = Number(/max-height:\s*calc\(100vh - (\d+)px\)/.exec(rule('body.overlay .scc'))![1])
    expect(taken).toBeGreaterThanOrEqual(top)
    expect(rule('body.overlay .scc')).toMatch(/display:\s*flex;[\s\S]*flex-direction:\s*column/)
  })

  it('lets the list shrink and scroll instead of fixing a height of its own', () => {
    const list = rule('body.overlay .scc-scroll')
    expect(list).toMatch(/min-height:\s*0/)
    expect(list).toMatch(/overflow-y:\s*auto/)
    expect(list).not.toMatch(/max-height/)
  })
})
