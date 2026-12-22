// The title of a subpage of Settings takes the focus when it opens (for the screen reader) and draws no ring; the two controls beside it keep theirs.

import { describe, expect, it } from 'vitest'
import settingsCss from './settings.css?raw'

describe('the focus ring of a subpage', () => {
  it('is not drawn around the title', () => {
    const rules = [...settingsCss.matchAll(/^([^{}\n]*\.settings-pane-title:focus[^{}\n]*)\{([^}]*)\}/gm)].filter(([, selector]) => selector!.includes('.subpage-head'))
    expect(rules.map(([, selector]) => selector).join()).toContain(':focus-visible')
    for (const [, , declarations] of rules) expect(declarations!.trim()).toBe('outline: none;')
  })

  it.each(['.subpage-back', '.subpage-open'])('is still drawn around %s', (control) => {
    expect(settingsCss).toContain(`${control}:focus-visible { outline: var(--focus-width) solid var(--focus);`)
  })
})
